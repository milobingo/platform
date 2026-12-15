using UnrealBuildTool;
public class DuindorpLiveEditorTarget : TargetRules
{
    public DuindorpLiveEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("DuindorpLive");
    }
}
