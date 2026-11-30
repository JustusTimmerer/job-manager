namespace TestHarness.Doubles;

// Public, because OutlookMail calls it late-bound from another assembly.
public sealed class UnreadableMail(string reason)
{
    public string Subject => throw new InvalidOperationException(reason);
}
