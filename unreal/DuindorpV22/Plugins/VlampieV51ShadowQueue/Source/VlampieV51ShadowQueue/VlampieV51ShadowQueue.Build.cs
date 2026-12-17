using UnrealBuildTool;
using System.IO;
public class VlampieV51ShadowQueue : ModuleRules
{
    public VlampieV51ShadowQueue(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.AddRange(new[] {"Core", "RenderCore", "Json"});
        PrivateIncludePaths.Add(Path.GetFullPath(Path.Combine(ModuleDirectory, "../../../../Source/DuindorpLive")));
    }
}
