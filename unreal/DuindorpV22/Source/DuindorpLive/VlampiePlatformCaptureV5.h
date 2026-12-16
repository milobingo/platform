#pragma once
// Opt-in PRIVATE rehearsal video sink. Never a source of audio, bingo state or
// programme authority. Triple GPU readback + one bounded async file writer;
// network/encoder stalls cannot block render, game control or official timers.
#include "CoreMinimal.h"
#include "Framework/Application/SlateApplication.h"
#include "Rendering/SlateRenderer.h"
#include "Slate/SlateViewportProvider.h"
#include "RHIGPUReadback.h"
#include "RHICommandList.h"
#include "RenderingThread.h"
#include "Async/Async.h"
#include "Misc/FileHelper.h"
#include "HAL/FileManager.h"
#include "Misc/ScopeLock.h"
#include "Serialization/JsonSerializer.h"
#include <atomic>
#if PLATFORM_LINUX
#include <sys/stat.h>
#include <unistd.h>
#endif
class FVlampiePlatformCaptureV5 : public TSharedFromThis<FVlampiePlatformCaptureV5,ESPMode::ThreadSafe>
{
    struct FBinding {FString GameId,EngineId,Environment,Epoch;int64 Generation=0,Game= -1,Studio= -1;double ExpiresAt=0;};
    FCriticalSection BindingMutex;FBinding AppliedBinding;
    struct FSlot {FBinding Binding;TUniquePtr<FRHIGPUTextureReadback> Readback;bool Pending=false;double At=0,UnixAt=0;uint64 Sequence=0;EPixelFormat Format=PF_Unknown;};
    FSlot Slots[3];FDelegateHandle Handle;FString Directory,BuildHash,CaptureId;
    std::atomic<bool> Busy{false},Closed{false};std::atomic<uint64> Dropped{0};
    uint64 Sequence=0;double LastCapture=0;TFuture<void> Writer;
    int32 Width=1280,Height=720;FString Role=TEXT("programme");
public:
    static TSharedPtr<FVlampiePlatformCaptureV5,ESPMode::ThreadSafe> Start(const FString& Ipc,const FString& Hash,bool Preview=false)
    {
        FString Dir;if(!FParse::Value(FCommandLine::Get(),Preview?TEXT("VlampiePlatformPreviewCaptureDirectory="):TEXT("VlampiePlatformCaptureDirectory="),Dir))return nullptr;
        FString Expected=FPaths::GetPath(FPaths::ConvertRelativePathToFull(Ipc))/(Preview?TEXT("preview-capture"):TEXT("capture"));FPaths::NormalizeFilename(Expected);FPaths::CollapseRelativeDirectories(Expected);
        FString Full=FPaths::ConvertRelativePathToFull(Dir);FPaths::NormalizeFilename(Full);FPaths::CollapseRelativeDirectories(Full);
        if(Full!=Expected||!IFileManager::Get().DirectoryExists(*Full)||!FSlateApplication::IsInitialized())return nullptr;
#if PLATFORM_LINUX
        struct stat St{};FTCHARToUTF8 Path(*Full);char Real[4096];
        if(lstat(Path.Get(),&St)!=0||!S_ISDIR(St.st_mode)||(St.st_mode&0777)!=0700||St.st_uid!=getuid()||!realpath(Path.Get(),Real)||Full!=UTF8_TO_TCHAR(Real))return nullptr;
#endif
        auto Capture=MakeShared<FVlampiePlatformCaptureV5,ESPMode::ThreadSafe>();Capture->Directory=Full;Capture->BuildHash=Hash;Capture->CaptureId=FGuid::NewGuid().ToString(EGuidFormats::DigitsWithHyphensLower);
        if(Preview){Capture->Width=640;Capture->Height=360;Capture->Role=TEXT("preview");}
        else Capture->Handle=FSlateApplication::Get().GetRenderer()->OnBackBufferReadyToPresent().AddSP(Capture,&FVlampiePlatformCaptureV5::OnFrame);
        UE_LOG(LogTemp,Display,TEXT("PLATFORMV51 PRIVATE_VIDEO %s registered %dx%d/30; no audio."),*Capture->Role,Capture->Width,Capture->Height);return Capture;
    }
    const FString& GetCaptureId() const{return CaptureId;}
    void BindAppliedState(const TSharedPtr<FJsonObject>& P)
    {
        const auto S=P->GetObjectField(TEXT("snapshot")),V=S->GetObjectField(TEXT("version"));FBinding B;
        B.GameId=P->GetStringField(TEXT("gameId"));B.EngineId=P->GetStringField(TEXT("engineId"));B.Environment=P->GetStringField(TEXT("environment"));B.Generation=int64(P->GetNumberField(TEXT("generation")));B.Epoch=S->GetStringField(TEXT("epoch"));B.Game=int64(V->GetNumberField(TEXT("game")));B.Studio=int64(V->GetNumberField(TEXT("studio")));B.ExpiresAt=P->GetNumberField(TEXT("expiresAt"));
        const TSharedPtr<FJsonObject>* Private=nullptr;if(P->TryGetObjectField(TEXT("privateBroadcast"),Private)&&Private&&Private->IsValid())B.ExpiresAt=FMath::Min(B.ExpiresAt,(*Private)->GetNumberField(TEXT("expiresAt")));
        FScopeLock Lock(&BindingMutex);AppliedBinding=MoveTemp(B);
    }
    void Stop()
    {
        Closed=true;if(Handle.IsValid()&&FSlateApplication::IsInitialized())FSlateApplication::Get().GetRenderer()->OnBackBufferReadyToPresent().Remove(Handle);
        FlushRenderingCommands();if(Writer.IsValid())Writer.Wait();
    }
private:
    void OnFrame(SWindow&,ISlateViewportProvider& Provider)
    {ProcessTexture_RenderThread(FTextureRHIRef(Provider.GetBackBufferResource()));}
public:
    // Called only on the render thread, after the independent scene capture pass.
    // It never reads or changes a camera or a programme/audio authority.
    void ProcessTexture_RenderThread(const FTextureRHIRef& Texture)
    {
        if(Closed||!Texture.IsValid())return;
        FBinding Binding;{FScopeLock Lock(&BindingMutex);Binding=AppliedBinding;}
        const double UnixNow=FMath::FloorToDouble((FDateTime::UtcNow()-FDateTime(1970,1,1)).GetTotalMilliseconds());
        if(Binding.GameId.IsEmpty()||Binding.Generation<1||Binding.Game<0||Binding.ExpiresAt<=UnixNow)return;
        const double Now=FPlatformTime::Seconds();auto& Cmd=FRHICommandListExecutor::GetImmediateCommandList();
        for(auto& Slot:Slots)if(Slot.Pending&&Slot.Readback->IsReady())
        {
            Slot.Pending=false;
            if(Busy.exchange(true)){++Dropped;continue;}
            int32 Pitch=0,ReadbackHeight=0;const uint8* Data=static_cast<uint8*>(Slot.Readback->Lock(Pitch,&ReadbackHeight));
            if(!Data||Pitch<Width||ReadbackHeight<Height){if(Data)Slot.Readback->Unlock();Busy=false;++Dropped;continue;}
            TArray<uint8> Pixels;Pixels.SetNumUninitialized(Width*this->Height*4);
            for(int32 Row=0;Row<this->Height;++Row)FMemory::Memcpy(Pixels.GetData()+Row*Width*4,Data+Row*Pitch*4,Width*4);
            Slot.Readback->Unlock();const uint64 FrameSeq=Slot.Sequence;const double At=Slot.At,UnixAt=Slot.UnixAt;const EPixelFormat Format=Slot.Format;const FBinding FrameBinding=Slot.Binding;
            auto Self=AsShared();Writer=Async(EAsyncExecution::ThreadPool,[Self,Pixels=MoveTemp(Pixels),FrameSeq,At,UnixAt,Format,FrameBinding]()mutable{
                const FString Filename=FString::Printf(TEXT("frame-%d.%s"),int(FrameSeq%3),Format==PF_B8G8R8A8?TEXT("bgra"):TEXT("rgba"));
                const FString Temp=Self->Directory/(Filename+TEXT(".tmp"));
                bool Good=FFileHelper::SaveArrayToFile(Pixels,*Temp)&&IFileManager::Get().Move(*(Self->Directory/Filename),*Temp,true);
                if(Good){auto Meta=MakeShared<FJsonObject>();Meta->SetNumberField(TEXT("version"),1);Meta->SetStringField(TEXT("role"),Self->Role);Meta->SetBoolField(TEXT("independentCamera"),Self->Role==TEXT("preview"));Meta->SetStringField(TEXT("captureId"),Self->CaptureId);Meta->SetNumberField(TEXT("sequence"),double(FrameSeq));Meta->SetNumberField(TEXT("slot"),FrameSeq%3);Meta->SetStringField(TEXT("file"),Filename);Meta->SetNumberField(TEXT("width"),Self->Width);Meta->SetNumberField(TEXT("height"),Self->Height);Meta->SetNumberField(TEXT("fps"),30);Meta->SetNumberField(TEXT("capturedAt"),UnixAt);Meta->SetNumberField(TEXT("writtenAt"),FMath::FloorToDouble((FDateTime::UtcNow()-FDateTime(1970,1,1)).GetTotalMilliseconds()));Meta->SetNumberField(TEXT("monotonicSeconds"),At);Meta->SetNumberField(TEXT("droppedFrames"),double(Self->Dropped.load()));Meta->SetStringField(TEXT("pixelFormat"),Format==PF_B8G8R8A8?TEXT("BGRA8"):TEXT("RGBA8"));Meta->SetStringField(TEXT("nativeBuildSha256"),Self->BuildHash);Meta->SetBoolField(TEXT("audio"),false);Meta->SetStringField(TEXT("gameId"),FrameBinding.GameId);Meta->SetStringField(TEXT("engineId"),FrameBinding.EngineId);Meta->SetStringField(TEXT("environment"),FrameBinding.Environment);Meta->SetNumberField(TEXT("generation"),double(FrameBinding.Generation));Meta->SetStringField(TEXT("epoch"),FrameBinding.Epoch);Meta->SetNumberField(TEXT("expiresAt"),FrameBinding.ExpiresAt);auto Version=MakeShared<FJsonObject>();Version->SetNumberField(TEXT("game"),double(FrameBinding.Game));Version->SetNumberField(TEXT("studio"),double(FrameBinding.Studio));Meta->SetObjectField(TEXT("appliedVersion"),Version);FString Raw;FJsonSerializer::Serialize(Meta,TJsonWriterFactory<>::Create(&Raw));const FString M=Self->Directory/TEXT("frame.json.tmp");Good=FFileHelper::SaveStringToFile(Raw,*M,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM)&&IFileManager::Get().Move(*(Self->Directory/TEXT("frame.json")),*M,true);}
                if(!Good)++Self->Dropped;Self->Busy=false;
            });
        }
        if(Now+.001<LastCapture)return;LastCapture=FMath::Max(LastCapture+1./30.,Now);
        const auto Desc=Texture->GetDesc();if(Desc.Extent.X!=Width||Desc.Extent.Y!=this->Height||(Desc.Format!=PF_B8G8R8A8&&Desc.Format!=PF_R8G8B8A8)){++Dropped;return;}
        for(auto& Slot:Slots)if(!Slot.Pending){if(!Slot.Readback)Slot.Readback=MakeUnique<FRHIGPUTextureReadback>(TEXT("VlampiePrivateFrame"));Slot.At=Now;Slot.UnixAt=UnixNow;Slot.Binding=Binding;Slot.Sequence=++Sequence;Slot.Format=Desc.Format;Cmd.Transition(FRHITransitionInfo(Texture.GetReference(),ERHIAccess::Unknown,ERHIAccess::CopySrc));Slot.Readback->EnqueueCopy(Cmd,Texture.GetReference());Cmd.Transition(FRHITransitionInfo(Texture.GetReference(),ERHIAccess::CopySrc,Role==TEXT("programme")?ERHIAccess::Present:ERHIAccess::SRVMask));Slot.Pending=true;return;}
        ++Dropped;
    }
};
