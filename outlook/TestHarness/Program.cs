using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Xml.Linq;
using JobManager.OutlookAddin;
using JobManager.OutlookAddin.Com;
using JobManager.OutlookAddin.Import;
using JobManager.OutlookAddin.Mail;
using JobManager.OutlookAddin.Ribbon;
using TestHarness.Doubles;
using TestHarness.Loading;

// Checks the add-in without installing it. Without --offline, it then creates
// an unsaved mail in the running Outlook, exports it, imports it into Job
// Manager, and discards it. It reads no existing mail.
namespace TestHarness;

internal static class Program
{
    private const string OfflineSwitch = "--offline";

    [STAThread]
    private static int Main(string[] args)
    {
        bool offline = args.Contains(OfflineSwitch);
        string[] positional = [.. args.Where(arg => arg != OfflineSwitch)];
        int port = 47898;
        if (positional.Length > 0
            && (!MailImporter.TryReadPort(positional[0], out port)
                || port == MailImporter.DefaultPort))
        {
            Console.WriteLine(
                $"The port '{positional[0]}' must be a number from 1 to 65535 "
                    + $"other than {MailImporter.DefaultPort}, the port of the "
                    + "real app.");
            return 2;
        }
        int failures = 0;
        void Check(string name, bool passed, string detail = "")
        {
            string suffix = detail.Length > 0 ? " :: " + detail : "";
            Console.WriteLine($"{(passed ? "PASS" : "FAIL")} {name}{suffix}");
            if (!passed)
            {
                failures++;
            }
        }

        Type type = typeof(Connect);
        Check(
            "COM class GUID",
            type.GUID == new Guid(Connect.ClassId),
            type.GUID.ToString("B"));
        Check(
            "ProgId",
            type.GetCustomAttribute<ProgIdAttribute>()?.Value
                == "JobManager.OutlookAddin");
        Check(
            "ComVisible",
            type.GetCustomAttribute<ComVisibleAttribute>()?.Value == true);
        Check(
            "ClassInterface AutoDispatch",
            type.GetCustomAttribute<ClassInterfaceAttribute>()?.Value
                == ClassInterfaceType.AutoDispatch);
        Check(
            "implements IDTExtensibility2 and IRibbonExtensibility",
            typeof(IDTExtensibility2).IsAssignableFrom(type)
                && typeof(IRibbonExtensibility).IsAssignableFrom(type));
        Check(
            "registration services see the COM class",
            new RegistrationServices().TypeRequiresRegistration(type));
        Check(
            "COM class name that install.ps1 registers",
            type.FullName == "JobManager.OutlookAddin.Connect",
            type.FullName ?? "(none)");

        var addin = new Connect();
        string[] ribbons = [RibbonXml.ExplorerRibbon, RibbonXml.ReadMailRibbon];
        foreach (string ribbon in ribbons)
        {
            string? xml = addin.GetCustomUI(ribbon);
            if (xml is null)
            {
                Check($"ribbon XML for {ribbon}", false, "no ribbon XML");
                continue;
            }
            var document = XDocument.Parse(xml);
            List<XElement> buttons =
            [
                .. document
                    .Descendants()
                    .Where(e => e.Name.LocalName == "button"),
            ];
            XElement? firstButton = buttons.FirstOrDefault();
            string image = firstButton?.Attribute("getImage") is null
                ? "imageMso"
                : "custom icon";
            Check(
                $"ribbon XML for {ribbon}",
                buttons.Count > 0
                    && buttons.All(
                        b => (string)b.Attribute("onAction") == "OnAttach"),
                $"{buttons.Count} buttons, image: {image}");
        }
        Check(
            "no ribbon for other windows",
            addin.GetCustomUI("Microsoft.Outlook.Appointment") is null);
        object? picture = addin.GetImage(null);
        Check(
            "icon picture created",
            picture is not null && Marshal.IsComObject(picture));
        ComObjects.Release(picture);

        const string Conflict =
            "{\"title\":\"Conflict\",\"status\":409,"
            + "\"detail\":\"This mail is already attached to this "
            + "application.\"}";
        Check(
            "problem detail is shown before the title",
            MailImporter.ProblemMessage(Conflict)
                == "This mail is already attached to this application.",
            MailImporter.ProblemMessage(Conflict) ?? "(none)");
        const string NotFound = "{\"title\":\"Not Found\",\"status\":404}";
        Check(
            "problem title is shown without a detail",
            MailImporter.ProblemMessage(NotFound) == "Not Found");

        string longSubject = new string('a', 99) + "\U0001F600 tail";
        string cut = OutlookMail.FileNameFor(longSubject);
        Check(
            "a long subject is cut between whole characters",
            !char.IsHighSurrogate(cut[cut.Length - ".msg".Length - 1]),
            cut);

        var unreadableName = new ExportedMail(
            "unreadable name",
            "a\uD83D.msg",
            [1, 2, 3],
            "incoming");
        var nextMail = new ExportedMail("next", "next.msg", [1, 2, 3], "incoming");
        int refusingPort = UnusedPort();
        ImportSummary partial;
        try
        {
            partial = MailImporter
                .ImportAllAsync([unreadableName, nextMail], [], refusingPort)
                .GetAwaiter()
                .GetResult();
        }
        catch (Exception exception)
        {
            partial = new ImportSummary();
            partial.Errors.Add("escaped: " + exception.Message);
        }
        Check(
            "one failing mail does not stop the next one",
            partial.Errors.Count == 1
                && partial.Errors[0].StartsWith("unreadable name: ")
                && partial.NotRunning,
            string.Join("; ", partial.Errors));
        string partialResult = Connect.ImportResult(partial) ?? "(none)";
        Check(
            "a stop names the failed mail and the mails that were not sent",
            partialResult.Contains("\n\nNot sent:\nnext\n")
                && partialResult.Contains("\n\nFailed:\nunreadable name: ")
                && partialResult.EndsWith("\n\nAttached: 0 of 2 mails."),
            partialResult.Replace("\n", " | "));

        var neverHandled = new ImportSummary();
        neverHandled.NotSent.Add("first");
        string neverHandledResult =
            Connect.ImportResult(neverHandled) ?? "(none)";
        Check(
            "a refusal before any mail says that Job Manager is not running",
            neverHandledResult
                == "Job Manager is not running. Start Job Manager and try again.",
            neverHandledResult);
        var attachedThenStopped = new ImportSummary { Imported = 1 };
        attachedThenStopped.NotSent.Add("second");
        string attachedThenStoppedResult =
            Connect.ImportResult(attachedThenStopped) ?? "(none)";
        Check(
            "a stop after an attached mail counts it and names the unsent one",
            attachedThenStoppedResult
                == "Job Manager does not answer. Start Job Manager, then "
                    + "attach the mails that were not sent.\n\nNot sent:\n"
                    + "second\n\nAttached: 1 of 2 mails.",
            attachedThenStoppedResult.Replace("\n", " | "));

        var records = new RecordingTraceListener();
        Trace.Listeners.Add(records);
        ImportSummary refused = MailImporter
            .ImportAllAsync([nextMail], [], refusingPort)
            .GetAwaiter()
            .GetResult();
        Trace.Listeners.Remove(records);
        records.Dispose();
        Check(
            "a refused connection is recorded",
            refused.NotRunning
                && records.Records.Contains("importing one mail failed")
                && records.Records.Contains("HttpRequestException"),
            refused.NotRunning ? "not running" : "running");

        var tooLarge = new ExportedMail(
            "too large",
            "large.msg",
            [1, 2, 3],
            "incoming");
        ImportSummary reset;
        using (var server = new ResettingServer())
        {
            reset = MailImporter
                .ImportAllAsync([tooLarge, nextMail], [], server.Port)
                .GetAwaiter()
                .GetResult();
        }
        Check(
            "a reset connection fails only its mail, "
                + "the next one is still sent",
            !reset.NotRunning
                && reset.Errors.Count == 2
                && reset.Errors[0].StartsWith("too large: ")
                && reset.Errors[1].StartsWith("next: "),
            (reset.NotRunning ? "not running; " : "")
                + string.Join("; ", reset.Errors));

        var lockedCopy = new FakeMail("locked copy", readOnlyCopy: true);
        string lockedExport;
        try
        {
            ExportedMail locked = OutlookMail.Export(lockedCopy, []);
            lockedExport = $"{locked.Data.Length} bytes";
        }
        catch (Exception exception)
        {
            lockedExport = "escaped: " + exception.GetType().Name;
        }
        lockedCopy.RemoveCopy();
        Check(
            "a copy that cannot be deleted still exports",
            lockedExport == "4 bytes",
            lockedExport);

        string unconnected;
        try
        {
            object application = new Connect().ConnectedApplication();
            unconnected = application is null ? "null" : "an application";
        }
        catch (InvalidOperationException exception)
        {
            unconnected = exception.Message;
        }
        Check(
            "a click before Outlook connects names the reason",
            unconnected == "Outlook has not connected the add-in.",
            unconnected);

        var failure = new InvalidOperationException("Outlook refused the copy.");
        (object Mail, string Line)[] exportProblems =
        [
            (new FakeMail("Interview"), "Interview: Outlook refused the copy."),
            (new FakeMail(""), "(no subject): Outlook refused the copy."),
            (
                new UnreadableMail("The item was deleted."),
                "(subject unreadable): Outlook refused the copy."
            ),
        ];
        foreach ((object mail, string line) in exportProblems)
        {
            string problem = Connect.ExportProblem(mail, failure);
            Check(
                $"an export problem names the mail: {line}",
                problem == line,
                problem);
        }

        string copies = Path.Combine(Path.GetTempPath(), "JobManager", "outlook");
        Directory.CreateDirectory(copies);
        string oldCopy = Path.Combine(copies, $"leftover-{Guid.NewGuid():N}.msg");
        string newCopy = Path.Combine(copies, $"current-{Guid.NewGuid():N}.msg");
        File.WriteAllBytes(oldCopy, [1]);
        File.SetLastWriteTimeUtc(oldCopy, DateTime.UtcNow.AddDays(-2));
        File.WriteAllBytes(newCopy, [1]);
        var sweeper = new FakeMail("sweep");
        OutlookMail.Export(sweeper, []);
        sweeper.RemoveCopy();
        bool oldGone = !File.Exists(oldCopy);
        bool newKept = File.Exists(newCopy);
        File.Delete(oldCopy);
        File.Delete(newCopy);
        Check(
            "an export deletes copies older than one day and keeps new ones",
            oldGone && newKept,
            $"old copy gone: {oldGone}, new copy kept: {newKept}");

        string readOnlyCopy = Path.Combine(copies, $"read-only-{Guid.NewGuid():N}.msg");
        File.WriteAllBytes(readOnlyCopy, [1]);
        File.SetLastWriteTimeUtc(readOnlyCopy, DateTime.UtcNow.AddDays(-2));
        File.SetAttributes(readOnlyCopy, FileAttributes.ReadOnly);
        var readOnlySweeper = new FakeMail("sweep read-only");
        OutlookMail.Export(readOnlySweeper, []);
        readOnlySweeper.RemoveCopy();
        bool readOnlyGone = !File.Exists(readOnlyCopy);
        if (!readOnlyGone)
        {
            File.SetAttributes(readOnlyCopy, FileAttributes.Normal);
            File.Delete(readOnlyCopy);
        }
        Check(
            "an export deletes an old read-only copy",
            readOnlyGone,
            $"read-only copy gone: {readOnlyGone}");

        (int Failed, int Imported, string Ending)[] resultCases =
        [
            (14, 3, "\n... and 4 more mails.\n\nAttached: 3 of 17 mails."),
            (11, 0, "\n... and 1 more mail.\n\nAttached: 0 of 11 mails."),
            (10, 1, "\n\nAttached: 1 of 11 mails."),
            (1, 0, "\n\nAttached: 0 of 1 mail."),
        ];
        foreach ((int failed, int imported, string ending) in resultCases)
        {
            var summary = new ImportSummary { Imported = imported };
            for (int index = 1; index <= failed; index++)
            {
                summary.Errors.Add($"mail {index}: refused");
            }
            string shown = string.Join(
                "\n",
                Enumerable.Range(1, Math.Min(failed, 10))
                    .Select(index => $"mail {index}: refused"));
            string expected =
                "Job Manager could not attach some mails.\n\n" + shown + ending;
            string? result = Connect.ImportResult(summary);
            Check(
                $"the result names {failed} failed, {imported} attached mails",
                result == expected,
                result?.Replace("\n", " | ") ?? "(none)");
        }

        (string? Value, bool Accepted, int Port)[] portCases =
        [
            (null, true, MailImporter.DefaultPort),
            ("47899", true, 47899),
            ("1", true, 1),
            ("65535", true, 65535),
            ("", false, 0),
            (" 47899", false, 0),
            ("+47899", false, 0),
            ("0", false, 0),
            ("65536", false, 0),
            ("4 7899", false, 0),
        ];
        foreach ((string? value, bool accepted, int expected) in portCases)
        {
            bool read = MailImporter.TryReadPort(value, out int readPort);
            Check(
                $"{MailImporter.PortVariable} '{value ?? "(unset)"}' "
                    + (accepted ? $"means port {expected}" : "is refused"),
                read == accepted && (!accepted || readPort == expected),
                read ? $"port {readPort}" : "refused");
        }

        string addinFile = typeof(Connect).Assembly.Location;
        string addinName = typeof(Connect).Assembly.FullName;
        string codeBaseRoot = Path.Combine(
            Path.GetTempPath(),
            $"jobmanager-codebase-{Guid.NewGuid():N}");
        foreach (string folderName in new[] { "a b", "ä", "x#y", "p%q" })
        {
            string copy = Path.Combine(
                codeBaseRoot,
                folderName,
                Path.GetFileName(addinFile));
            Directory.CreateDirectory(Path.GetDirectoryName(copy));
            File.Copy(addinFile, copy);
            string raw = "file:///" + copy.Replace('\\', '/');
            string escaped = raw.Replace(
                $"/{folderName}/",
                $"/{Uri.EscapeDataString(folderName)}/");
            string fromRaw =
                CodeBaseLoader.LoadedFrom(addinName, raw, codeBaseRoot);
            string fromEscaped =
                CodeBaseLoader.LoadedFrom(addinName, escaped, codeBaseRoot);
            Check(
                $"the raw CodeBase loads the add-in from '{folderName}', "
                    + "the escaped one does not",
                fromRaw == copy
                    && fromEscaped == nameof(FileNotFoundException),
                $"raw: {fromRaw}, escaped: {fromEscaped}");
        }
        Directory.Delete(codeBaseRoot, recursive: true);

        if (offline)
        {
            return failures == 0 ? 0 : 1;
        }

        object? outlook = null;
        object? session = null;
        object? item = null;
        try
        {
            outlook = Marshal.GetActiveObject("Outlook.Application");
            session = ((dynamic)outlook).Session;
            item = ((dynamic)outlook).CreateItem(0);
            dynamic mail = item;
            string subject = $"Job Manager add-in test {DateTime.Now:HHmmss}";
            mail.Subject = subject;
            mail.To = "recruiting@contoso-test.example";
            mail.Body = "This mail was created by the add-in test. It was never saved or sent.";

            string[] ownAddresses = OutlookMail.OwnAddresses(session);
            Check(
                "own account addresses read",
                ownAddresses.Length > 0,
                $"{ownAddresses.Length} address(es)");

            ExportedMail exported = OutlookMail.Export(item, ownAddresses);
            Check(
                "exported as .msg",
                exported.Data.Length > 1000
                    && exported.Data[0] == 0xD0
                    && exported.Data[1] == 0xCF,
                $"{exported.FileName}, {exported.Data.Length} bytes, "
                    + $"direction {exported.Direction}");
            if (args.Length > 1)
            {
                File.WriteAllBytes(args[1], exported.Data);
            }
            Check(
                "file name from subject",
                exported.FileName == subject + ".msg",
                exported.FileName);

            ImportSummary summary = MailImporter
                .ImportAllAsync([exported], ownAddresses, port)
                .GetAwaiter()
                .GetResult();
            Check(
                "import into Job Manager",
                summary.Imported == 1
                    && !summary.NotRunning
                    && summary.Errors.Count == 0,
                $"imported {summary.Imported}, errors: "
                    + string.Join("; ", summary.Errors));

            ImportSummary unreachable = MailImporter
                .ImportAllAsync([exported], ownAddresses, UnusedPort())
                .GetAwaiter()
                .GetResult();
            Check("no Job Manager on the port is reported", unreachable.NotRunning);

            var broken = new ExportedMail("broken", "broken.msg", [1, 2, 3], "incoming");
            ImportSummary rejected = MailImporter
                .ImportAllAsync([broken], ownAddresses, port)
                .GetAwaiter()
                .GetResult();
            Check(
                "server error message is shown",
                rejected.Errors.Count == 1
                    && rejected.Errors[0].Contains("not a mail"),
                string.Join("; ", rejected.Errors));

            Console.WriteLine("SUBJECT=" + subject);
        }
        catch (Exception exception)
        {
            Check("unexpected error", false, exception.ToString());
        }
        finally
        {
            if (item is not null)
            {
                const int DiscardChanges = 1;
                ((dynamic)item).Close(DiscardChanges);
            }
            ComObjects.Release(item);
            ComObjects.Release(session);
            ComObjects.Release(outlook);
        }

        return failures == 0 ? 0 : 1;
    }

    private static int UnusedPort()
    {
        var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        int port = ((IPEndPoint)listener.LocalEndpoint).Port;
        listener.Stop();
        return port;
    }
}
