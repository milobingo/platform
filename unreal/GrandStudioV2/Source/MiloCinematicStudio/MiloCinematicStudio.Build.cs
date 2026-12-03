using UnrealBuildTool;

public class MiloCinematicStudio : ModuleRules
{
    public MiloCinematicStudio(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine", "InputCore", "CinematicCamera", "HTTP", "Json", "JsonUtilities"
        });
    }
}
