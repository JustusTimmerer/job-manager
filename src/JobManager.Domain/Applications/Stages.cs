namespace JobManager.Domain.Applications;

// The furthest step of the hiring process. Only the user sets it. No stage
// (null) is the default.
public static class Stages
{
    public const string Applied = "applied";
    public const string Interview1 = "interview1";
    public const string Interview2 = "interview2";
    public const string Assessment = "assessment";
    public const string Onsite = "onsite";
    public const string Offer = "offer";

    public static readonly string[] All = [Applied, Interview1, Interview2, Assessment, Onsite, Offer];

    public static bool IsKnown(string? stage) => All.Contains(stage);
}
