using System.Reflection;

namespace TestHarness.Loading;

// Loads an assembly by its name and a CodeBase in a fresh application domain
// that cannot probe for it, as the COM activation inside Outlook does. The
// loader runs from a copy in a folder that holds no copy of the assembly at its
// top level, because a loader next to the assembly finds it without the
// CodeBase.
internal sealed class CodeBaseLoader : MarshalByRefObject
{
    public static string LoadedFrom(
        string assemblyName,
        string codeBase,
        string loaderFolder)
    {
        string loaderCopy = Path.Combine(
            loaderFolder,
            Path.GetFileName(typeof(CodeBaseLoader).Assembly.Location));
        if (!File.Exists(loaderCopy))
        {
            File.Copy(typeof(CodeBaseLoader).Assembly.Location, loaderCopy);
        }

        var setup = new AppDomainSetup
        {
            ApplicationBase = loaderFolder,
            DisallowApplicationBaseProbing = true,
        };
        var domain = AppDomain.CreateDomain("CodeBase", null, setup);
        try
        {
            var loader = (CodeBaseLoader)domain.CreateInstanceFromAndUnwrap(
                loaderCopy,
                typeof(CodeBaseLoader).FullName);
            return loader.Load(assemblyName, codeBase);
        }
        finally
        {
            AppDomain.Unload(domain);
        }
    }

    public string Load(string assemblyName, string codeBase)
    {
        try
        {
            return Assembly.Load(
                new AssemblyName(assemblyName) { CodeBase = codeBase })
                .Location;
        }
        catch (FileNotFoundException exception)
        {
            return exception.GetType().Name;
        }
    }
}
