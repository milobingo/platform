#include "CoreMinimal.h"
#include "Modules/ModuleManager.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "Misc/FileHelper.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "ShaderCore.h"
#include "VlampieSHA256.h"

// Opt-in project-only shader experiment. The installed Engine, original
// project, material graphs, shadow flags and overflow diagnostics stay intact.
class FVlampieV51ShadowQueue final : public IModuleInterface
{
    static FString HashBytes(const TArray<uint8>& Bytes)
    {
        const auto Digest=VlampieSHA256::Digest(Bytes.GetData(),Bytes.Num());
        return BytesToHex(Digest.data(),32).ToLower();
    }
public:
    virtual void StartupModule() override
    {
        if(!FParse::Param(FCommandLine::Get(),TEXT("VlampieV51ShadowQueue")))return;
        const FString Project=FPaths::ConvertRelativePathToFull(FPaths::ProjectDir());
        if(Project!=TEXT("/tmp/vlampie-v51-native-20261216/project/")&&Project!=TEXT("/tmp/vlampie-v51-shadow-queue-candidate-20261216/project/"))
        {UE_LOG(LogTemp,Error,TEXT("V51_SHADOW_QUEUE_REJECTED project"));return;}
        FString Raw;TSharedPtr<FJsonObject> Manifest;
        if(!FFileHelper::LoadFileToString(Raw,*(Project/TEXT("Platform-V51-ShadowQueue.json")))||!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Raw),Manifest)||!Manifest.IsValid())
        {UE_LOG(LogTemp,Error,TEXT("V51_SHADOW_QUEUE_REJECTED manifest"));return;}
        double Version=0,Changelist=0,Factor=0;FString Folder;
        const TArray<TSharedPtr<FJsonValue>>* Files=nullptr;
        if(!Manifest->TryGetNumberField(TEXT("version"),Version)||Version!=1||!Manifest->TryGetNumberField(TEXT("engineChangelist"),Changelist)||Changelist!=60738873||
           !Manifest->TryGetNumberField(TEXT("queueFactor"),Factor)||(Factor!=32&&Factor!=48)||!Manifest->TryGetStringField(TEXT("directory"),Folder)||
           Folder!=FString::Printf(TEXT("Shaders/VlampieV51VirtualShadowMaps%d"),int32(Factor))||!Manifest->TryGetArrayField(TEXT("files"),Files)||!Files||Files->Num()!=40)
        {UE_LOG(LogTemp,Error,TEXT("V51_SHADOW_QUEUE_REJECTED scope"));return;}
        for(const auto& Item:*Files)
        {
            const auto Row=Item->AsObject();FString Name,Hash,EngineHash;TArray<uint8> Bytes,Original;
            if(!Row||!Row->TryGetStringField(TEXT("path"),Name)||Name.Contains(TEXT(".."))||Name.Contains(TEXT("/"))||
               !Row->TryGetStringField(TEXT("sha256"),Hash)||Hash.Len()!=64||!Row->TryGetStringField(TEXT("engineSha256"),EngineHash)||EngineHash.Len()!=64||
               !FFileHelper::LoadFileToArray(Bytes,*(Project/Folder/Name))||HashBytes(Bytes)!=Hash||
               !FFileHelper::LoadFileToArray(Original,*(FPaths::EngineDir()/TEXT("Shaders/Private/VirtualShadowMaps")/Name))||HashBytes(Original)!=EngineHash)
            {UE_LOG(LogTemp,Error,TEXT("V51_SHADOW_QUEUE_REJECTED bytes"));return;}
        }
        AddShaderSourceDirectoryMapping(TEXT("/Engine/Private/VirtualShadowMaps"),Project/Folder);
        UE_LOG(LogTemp,Display,TEXT("V51_SHADOW_QUEUE_MAPPED factor=%d engineCL=60738873 files=40 stockOverflowDiagnostics=true"),int32(Factor));
    }
};
IMPLEMENT_MODULE(FVlampieV51ShadowQueue,VlampieV51ShadowQueue)
