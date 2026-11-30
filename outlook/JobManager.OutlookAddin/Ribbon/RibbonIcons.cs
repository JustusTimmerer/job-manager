using System.Drawing;
using System.Runtime.InteropServices;
using JobManager.OutlookAddin.Com;
using JobManager.OutlookAddin.Diagnostics;

namespace JobManager.OutlookAddin.Ribbon;

// Office takes ribbon images as IPictureDisp. An icon picture, unlike a bitmap
// picture, keeps the transparent edges of the PNG.
internal static class RibbonIcons
{
    private const int PictureTypeIcon = 3;
    private static readonly Guid _pictureDispatchInterfaceId =
        new("7BF80981-BF32-101A-8BBB-00AA00300CAB");
    private static bool? _available;

    public static bool Available
    {
        get
        {
            if (_available is null)
            {
                try
                {
                    object picture = Create(16);
                    _available = picture is not null;
                    ComObjects.Release(picture);
                }
                catch (Exception exception)
                {
                    SwallowedExceptions.Unexpected("creating the ribbon icon", exception);
                    _available = false;
                }
            }
            return _available.Value;
        }
    }

    public static object Create(int size)
    {
        string name = size <= 16
            ? "JobManager.OutlookAddin.icon16.png"
            : "JobManager.OutlookAddin.icon32.png";
        using Stream stream = typeof(RibbonIcons).Assembly
            .GetManifestResourceStream(name);
        using var bitmap = new Bitmap(stream);
        var description = new PictureDescription
        {
            Size = Marshal.SizeOf(typeof(PictureDescription)),
            Type = PictureTypeIcon,
            Handle = bitmap.GetHicon(),
        };
        Guid interfaceId = _pictureDispatchInterfaceId;
        OleCreatePictureIndirect(ref description, ref interfaceId, true, out object picture);
        return picture;
    }

    // PICTDESC. Extra1 and Extra2 pad its union to the largest member.
    [StructLayout(LayoutKind.Sequential)]
    private struct PictureDescription
    {
        public int Size;
        public int Type;
        public IntPtr Handle;
        public int Extra1;
        public int Extra2;
    }

    [DllImport("oleaut32.dll", PreserveSig = false)]
    private static extern void OleCreatePictureIndirect(
        ref PictureDescription description,
        ref Guid interfaceId,
        [MarshalAs(UnmanagedType.Bool)] bool ownsHandle,
        [MarshalAs(UnmanagedType.IDispatch)] out object picture);
}
