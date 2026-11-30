using System.Runtime.InteropServices;

namespace JobManager.OutlookAddin.Com;

// Copies of the Extensibility.dll and Office.dll interfaces, so that no interop
// assembly ships. The GUIDs and signatures must stay equal to the originals.
public enum ConnectMode
{
    AfterStartup = 0,
    Startup = 1,
    External = 2,
    CommandLine = 3,
}

public enum DisconnectMode
{
    HostShutdown = 0,
    UserClosed = 1,
}

[ComImport]
[Guid("B65AD801-ABAF-11D0-BB8B-00A0C90F2744")]
[TypeLibType(4160)]
public interface IDTExtensibility2
{
    [DispId(1)]
    void OnConnection(
        [In, MarshalAs(UnmanagedType.IDispatch)] object application,
        [In] ConnectMode connectMode,
        [In, MarshalAs(UnmanagedType.IDispatch)] object addInInstance,
        [In, MarshalAs(
            UnmanagedType.SafeArray,
            SafeArraySubType = VarEnum.VT_VARIANT)]
        ref Array custom);

    [DispId(2)]
    void OnDisconnection(
        [In] DisconnectMode removeMode,
        [In, MarshalAs(
            UnmanagedType.SafeArray,
            SafeArraySubType = VarEnum.VT_VARIANT)]
        ref Array custom);

    [DispId(3)]
    void OnAddInsUpdate(
        [In, MarshalAs(
            UnmanagedType.SafeArray,
            SafeArraySubType = VarEnum.VT_VARIANT)]
        ref Array custom);

    [DispId(4)]
    void OnStartupComplete(
        [In, MarshalAs(
            UnmanagedType.SafeArray,
            SafeArraySubType = VarEnum.VT_VARIANT)]
        ref Array custom);

    [DispId(5)]
    void OnBeginShutdown(
        [In, MarshalAs(
            UnmanagedType.SafeArray,
            SafeArraySubType = VarEnum.VT_VARIANT)]
        ref Array custom);
}

[ComImport]
[Guid("000C0396-0000-0000-C000-000000000046")]
[TypeLibType(4160)]
public interface IRibbonExtensibility
{
    [DispId(1)]
    [return: MarshalAs(UnmanagedType.BStr)]
    string? GetCustomUI([In, MarshalAs(UnmanagedType.BStr)] string ribbonId);
}

[ComImport]
[Guid("000C0395-0000-0000-C000-000000000046")]
[TypeLibType(4160)]
public interface IRibbonControl
{
    [DispId(1)]
    string Id { [return: MarshalAs(UnmanagedType.BStr)] get; }

    [DispId(2)]
    object Context { [return: MarshalAs(UnmanagedType.IDispatch)] get; }

    [DispId(3)]
    string Tag { [return: MarshalAs(UnmanagedType.BStr)] get; }
}
