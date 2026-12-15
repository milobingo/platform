using UnrealBuildTool;
public class DuindorpLiveTarget : TargetRules
{
    public DuindorpLiveTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DuindorpLive");
    }
}
