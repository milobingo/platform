using UnrealBuildTool;
public class DuindorpLive : ModuleRules
{
    public DuindorpLive(ReadOnlyTargetRules target) : base(target) {
        RuntimeDependencies.Add("$(ProjectDir)/Content/V14/Sign.dlb", StagedFileType.UFS);
        RuntimeDependencies.Add("$(ProjectDir)/Content/V14/Studio.txt", StagedFileType.UFS);
        RuntimeDependencies.Add("$(ProjectDir)/Content/V22/strand.dlv", StagedFileType.UFS);
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new [] { "Core","CoreUObject","Engine","InputCore","ProceduralMeshComponent","Json","Slate","SlateCore","AudioMixer","RHI","RenderCore" });
    }
}
