using JobManager.Infrastructure.Outlook;

namespace JobManager.Tests.Unit.Infrastructure.Outlook;

public sealed class FileUriTests
{
    [Fact]
    public void FromPath_CharactersThatAUriEscapes_StayRaw()
    {
        string codeBase = FileUri.FromPath(
            @"C:\Users\anna\Job Manager #1 100% {x} [y] ä 😀\OutlookAddin\"
            + "JobManager.OutlookAddin.dll");

        Assert.Equal(
            "file:///C:/Users/anna/Job Manager #1 100% {x} [y] ä 😀/"
                + "OutlookAddin/JobManager.OutlookAddin.dll",
            codeBase);
    }

    [Fact]
    public void FromPath_CharactersOfAUriPath_StayAsTheyAre()
    {
        string codeBase = FileUri.FromPath(
            @"C:\a-b.c_d~e!f$g&h'i(j)k*l+m,n;o=p@q\Az09.dll");

        Assert.Equal(
            "file:///C:/a-b.c_d~e!f$g&h'i(j)k*l+m,n;o=p@q/Az09.dll",
            codeBase);
    }

    [Fact]
    public void EarlierForms_EscapedCharacters_GiveTheFormsOfEarlierSetups()
    {
        IReadOnlyList<string> forms = FileUri.EarlierForms(
            @"C:\Users\anna\Job Manager #1 100% {x} [y] ä 😀\OutlookAddin\"
            + "JobManager.OutlookAddin.dll");

        Assert.Equal(
            [
                "file:///C:/Users/anna/Job%20Manager%20#1%20100%%20{x}%20[y]%20"
                    + "%C3%A4%20%ED%A0%BD%ED%B8%80/OutlookAddin/"
                    + "JobManager.OutlookAddin.dll",
                "file:///C:/Users/anna/Job%20Manager%20%231%20100%25%20%7Bx%7D"
                    + "%20%5By%5D%20%C3%A4%20%F0%9F%98%80/OutlookAddin/"
                    + "JobManager.OutlookAddin.dll",
            ],
            forms);
    }
}
