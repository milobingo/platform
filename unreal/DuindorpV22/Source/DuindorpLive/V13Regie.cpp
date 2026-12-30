#include "V13Regie.h"
#include "VlampieCustomization.h"
#include "VlampieSHA256.h"
#include "VlampiePlatformCaptureV5.h"
#include "Engine/SceneCapture2D.h"
#include "Components/SceneCaptureComponent2D.h"
#include "Engine/TextureRenderTarget2D.h"
#include "TextureResource.h"
#include "Components/LightComponent.h"
#include "Modules/ModuleManager.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Font.h"
#include "Engine/World.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "Engine/GameViewportClient.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/Pawn.h"
#include "Components/AudioComponent.h"
#include "Sound/SoundWaveProcedural.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Misc/DateTime.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/MemoryReader.h"
#include "UnrealClient.h"
#include "FHouding.h"
#include "FBord.h"
#include "FTrekking.h"
#include "V14Sign.h"
#include "V14Film.h"
#include "V22Licht.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"

void AV13Titels::DrawHUD()
{
    Super::DrawHUD();
    if (!Canvas||!GEngine||(Midden.IsEmpty()&&!bNood)) return;
    const float W=Canvas->SizeX, H=Canvas->SizeY, S=FMath::Min(W/1920.f,H/1080.f);
    const FLinearColor Ink(.004f,.011f,.052f,.94f),Gold(1.f,.68f,.19f,1.f);
    UFont* Font=GEngine->GetLargeFont();
    if (!Font) return;
    auto Titel=[&](const FString& Str,float Y,float Size,FLinearColor Color,float Limit)
    {
        float Xw=0,Yh=0;
        GetTextSize(Str,Xw,Yh,Font,1.f);
        if (Xw<=0||Yh<=0) return;
        const float Zoom=FMath::Min(Limit*S/Xw,Size*S/Yh);
        DrawText(Str,Color,(W-Xw*Zoom)*.5f,Y-Yh*Zoom*.5f,Font,Zoom);
    };
    if (bNood)
    {
        DrawRect(FLinearColor(.004f,.011f,.052f,1.f),0,0,W,H);
        DrawRect(Gold,W*.32f,H*.47f,W*.36f,3*S);
        Titel(VlampieCustom::Title(),H*.39f,75,Gold,1390);
        Titel(TEXT("We zijn zo terug"),H*.56f,60,FLinearColor::White,1280);
        return;
    }
    // A compact navy plaque leaves the medal, machine and character unobstructed.
    const FLinearColor Line(.62f,.35f,.078f,.94f),Rim(.055f,.128f,.32f,.92f);
    auto Panel=[&](float Y,float Width,float Height)
    {
        float X=(W-Width*S)*.5f;
        DrawRect(Ink,X,Y,Width*S,Height*S);
        DrawRect(Rim,X,Y+4*S,Width*S,5*S);
        DrawRect(Gold,X,Y,Width*S,3*S);
        DrawRect(Line,X,Y+(Height-3)*S,Width*S,3*S);
        for (int I=0;I<2;++I)
        {
            float Edge=X+(I?Width-6.f:0.f)*S;
            DrawRect(Line,Edge,Y,6*S,Height*S);
            DrawRect(Gold,Edge,Y+Height*S*.32f,6*S,Height*S*.36f);
            float Dot=X+(I?Width-28.f:28.f)*S;
            for(int N=0;N<3;++N)
                DrawRect(N==1?Gold:Line,Dot-3*S,Y+Height*S*.5f+(N*14-17)*S,6*S,6*S);
        }
    };
    if (bGroot)
    {
        bool Compact=Onder.IsEmpty();
        float Width=Compact?(Midden.Len()<5?550.f:828.f):1160.f;
        float Y=H-(Compact?192.f:247.f)*S;
        Panel(Y,Width,Compact?139.f:194.f);
        Titel(Boven,Y+36*S,34,Gold,Width-110.f);
        Titel(Midden,Y+91*S,72,FLinearColor::White,Width-115.f);
        if(!Compact)Titel(Onder,Y+156*S,37,Gold,Width-115.f);
    }
    else
    {
        Panel(32*S,1440,70);
        Titel(Boven+TEXT("     |     ")+Midden,67*S,42,FLinearColor::White,1320);
        if (!Onder.IsEmpty())
        {
            Panel(H-124*S,1660,81);
            Titel(Onder,H-83*S,46,Gold,1540);
        }
    }
}

namespace
{
using FDict=TSharedPtr<FJsonObject>;
FDict ReadData13(const FString& Path)
{
    FString Raw;
    if (!FFileHelper::LoadFileToString(Raw,*Path)) return nullptr;
    FDict Val;
    if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Raw),Val)) return nullptr;
    return Val;
}
double Time13()
{
    return (FDateTime::UtcNow()-FDateTime(1970,1,1)).GetTotalSeconds();
}
float Ease13(float X) { X=FMath::Clamp(X,0.f,1.f);return X*X*(3.f-2.f*X); }
}
struct FStudioV13
{
    FString Base=FPaths::ProjectSavedDir()/TEXT("V13");
    UWorld* W=nullptr;
    TWeakObjectPtr<APlayerController> Player;
    TWeakObjectPtr<ACameraActor> Camera;
    TWeakObjectPtr<UAudioComponent> Music;
    TStrongObjectPtr<UMaterialInterface> Master;
    TArray<TWeakObjectPtr<UProceduralMeshComponent>> Objects;
    TArray<uint8> Data;
    TUniquePtr<FMemoryReader> Stream;
    TArray<int32> Balls,Before;
    TArray<FDict> Schedule;
    FDict Active,Details;
    FHouding Host;
    FBord Board;
    FTrekking Draw;
    FV14Sign Sign;
    FV14Film Film;
    FV22Licht Licht;
    FString Key,Kind,Title,Rule,Winner;
    double NextRead=0,Start=0;
    float Length=0,Duration=0,Global=0;
    int32 Frame=-1, Count=0, PF=-1, Shot=0, Warm=0;
    bool bProof=false,bPlaying=false,bAudio=false,bReady=false;
    float Pose[6]={};
    #include "V22Speler.inl"
    #include "VlampiePlatformV5.inl"
    #include "VlampiePlatformGamesV5.inl"
    void Begin(UWorld* InWorld,APlayerController* PC)
    {
        W=InWorld; Player=PC;
        if(bPlatformV5&&(Film.bRecord||FParse::Param(FCommandLine::Get(),TEXT("Legacy15"))||FParse::Param(FCommandLine::Get(),TEXT("V13Proof"))))
        {UE_LOG(LogTemp,Error,TEXT("Platform mode cannot run standalone proof, film or legacy transports."));return;}
        bProof=FParse::Param(FCommandLine::Get(),TEXT("V13Proof"));
        if (Film.bRecord)
        {
            FString Take;
            if (FParse::Value(FCommandLine::Get(),TEXT("V14Take="),Take) && Take.Len()==14)
            {
                bool bValidTake=true;
                for (TCHAR Ch : Take) if (!FChar::IsDigit(Ch)) bValidTake=false;
                if (bValidTake) Base=Base/(FString(TEXT("Opname-"))+Take);
            }
        }
        Master.Reset(LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/DuindorpLive/V13/M_Spel.M_Spel")));
        if (!Master.IsValid()||!Host.Init(W)||!Board.Init(W)||!Draw.Init(W))
        {
            UE_LOG(LogTemp,Error,TEXT("V13 installation incomplete. Check install.py log and asset versions."));
            Close();
            if (bProof || Film.bRecord) FPlatformMisc::RequestExit(false);
            return;
        }
        if (!Sign.Init(W,Master.Get()))
        {
            UE_LOG(LogTemp,Warning,TEXT("V14 sign unavailable. Check Content/V14/Sign.dlb and SM_Studio_03_00. Original retained."));
            if (Film.bRecord) {Close();FPlatformMisc::RequestExit(false);return;}
        }
        V22=bPlatformV5||(!bProof&&!Film.bRecord&&!FParse::Param(FCommandLine::Get(),TEXT("Legacy15")));
        if(V22)
        {
            Base=FPaths::ProjectSavedDir()/TEXT("V22");
            IFileManager::Get().MakeDirectory(*Base,true);
            Licht.Init(W,Master.Get());
            UE_LOG(LogTemp,Display,TEXT("V22 ONLINE | player %s"),*Base);
        }
        if (bProof)
        {
            const FDict Test=ReadData13(Base/TEXT("proof.json"));
            if (Test) for (const auto& J:Test->GetArrayField(TEXT("cues"))) Schedule.Add(J->AsObject());
        }
        Camera=W->SpawnActor<ACameraActor>();
        if (!Camera.IsValid()) return;
        Camera->GetCameraComponent()->SetConstraintAspectRatio(false);
        PC->bAutoManageActiveCameraTarget=false;
        PC->SetViewTarget(Camera.Get());
        PC->ClientSetHUD(AV13Titels::StaticClass());
        if (APawn* Pawn=PC->GetPawn()) Pawn->SetActorHiddenInGame(true);
        bReady=InitPlatformV5();
        if(!bReady){Close();return;}
        UE_LOG(LogTemp,Display,TEXT("V13 ONLINE %s"),*Base);
    }
    void Clear()
    {
        for (auto M:Objects) if(M.IsValid()) M->DestroyComponent();
        Objects.Empty();
        StopTracks();
        if(Music.IsValid()) Music->Stop();
        Music.Reset();Stream.Reset();Data.Empty();Details.Reset();
        bPlaying=false;bAudio=false;Frame=-1;
        if(Player.IsValid()) if(auto* H=Cast<AV13Titels>(Player->GetHUD())) H->Midden.Empty();
    }
    void Close()
    {
        StopPlatformPreviewV51();StopPlatformCallBubblesV51();
        if(PlatformCapture){PlatformCapture->Stop();PlatformCapture.Reset();}
        Clear();
        if(V22)Licht.Restore();
        Sign.Restore();Draw.Restore();Board.Restore();Host.Restore();
        if (Camera.IsValid()) Camera->Destroy();
        Camera.Reset();Master.Reset();bReady=false;
    }
    int32 Int()
    {
        int32 V=0;(*Stream)<<V;return V;
    }
    bool ReadObjects()
    {
        if (!FFileHelper::LoadFileToArray(Data,*(Base/(Key+TEXT(".bin"))))) return false;
        return ReadObjectsData();
    }
    bool ReadObjectsData()
    {
        Stream=MakeUnique<FMemoryReader>(Data);
        if (Int()!=13009||Int()!=30) return false;
        Count=Int();const int32 N=Int();
        if (Count<1||Count>3400||N<0||N>4096) return false;
        for(int32 O=0;O<N;++O)
        {
            const int32 V=Int(),I=Int();
            if(V<1||V>2000000||I<3||I%3||I>12000000||Stream->Tell()+32+24LL*V+4LL*I>Data.Num()) return false;
            float C[8]; Stream->Serialize(C,32);
            TArray<FVector> P,Normals;TArray<int32> Idx;
            P.Reserve(V);Normals.Reserve(V);Idx.SetNumUninitialized(I);
            for (int32 J=0;J<V;++J)
            {
                float A[6];Stream->Serialize(A,24);
                P.Emplace(A[0],A[1],A[2]); Normals.Emplace(A[3],A[4],A[5]);
            }
            Stream->Serialize(Idx.GetData(),I*4);
            for(int32 X:Idx) if(X<0||X>=V) return false;
            auto* M=NewObject<UProceduralMeshComponent>(Camera.Get());
            M->SetMobility(EComponentMobility::Movable);
            M->SetCollisionEnabled(ECollisionEnabled::NoCollision);
            M->SetCastShadow(C[3]+C[4]+C[5]<.4f);
            M->SetVisibility(false);
            M->CreateMeshSection(0,P,Idx,Normals,TArray<FVector2D>(),TArray<FColor>(),TArray<FProcMeshTangent>(),false);
            auto* MI=UMaterialInstanceDynamic::Create(Master.Get(),M);
            MI->SetVectorParameterValue(TEXT("Tint"),FLinearColor(C[0],C[1],C[2]));
            MI->SetVectorParameterValue(TEXT("Lamp"),FLinearColor(C[3],C[4],C[5]));
            MI->SetScalarParameterValue(TEXT("Metaal"),C[6]);
            MI->SetScalarParameterValue(TEXT("Ruw"),C[7]);
            M->SetMaterial(0,MI);M->RegisterComponent();
            Objects.Add(M);
        }
        return !Stream->IsError();
    }
    bool Advance(int32 To)
    {
        if (To<Frame||!Stream) return false;
        while(Frame<To)
        {
            ++Frame;
            Stream->Serialize(Pose,24);
            for (int32 J=0;J<=Objects.Num();++J)
            {
                if(Stream->IsError()) return false;
                int32 K=Int();if(K==-1) break;
                if(!Objects.IsValidIndex(K)||!Objects[K].IsValid())return false;
                auto* M=Objects[K].Get();
                bool Show=Int()!=0;
                if (Show)
                {
                    float B[10];Stream->Serialize(B,40);
                    if(Stream->IsError())return false;
                    FQuat Q(B[3],B[4],B[5],B[6]);Q.Normalize();
                    M->SetWorldTransform(FTransform(Q,FVector(B[0],B[1],B[2]),FVector(B[7],B[8],B[9])));
                }
                const bool Visible=Show&&!(bPlatformV5&&PlatformResultPreparing);
                if (Visible!=M->IsVisible()) M->SetVisibility(Visible);
            }
        }
        return !Stream->IsError();
    }
    void Load(FDict D)
    {
        if(bPlatformV5)return; // Local cue files never mutate an integrated presentation.
        Clear();Active=D;Key=D->GetStringField(TEXT("file"));
        if (Key.Len()!=20) return;
        for (TCHAR Ch:Key) if (!FChar::IsHexDigit(Ch)) return;
        Kind=D->GetStringField(TEXT("game"));
        Duration=D->GetNumberField(TEXT("duration"));
        Length=D->GetNumberField(TEXT("total"));
        Start=D->GetNumberField(TEXT("start"))*.001;
        Balls.Reset();
        for(const auto& B:D->GetArrayField(TEXT("balls"))) Balls.Add(int32(B->AsNumber()));
        Before=Balls;
        if (Kind==TEXT("ball")&&!Before.IsEmpty()&&(!V22||!bReplay)) Before.Pop();
        if (Kind==TEXT("reset")||(!V22&&!bProof&&Time13()-Start>=Length)) { Board.Set(Balls);return; }
        Board.Set(Before);
        const auto& Names=D->GetArrayField(TEXT("players"));
        int32 Index=int32(D->GetNumberField(TEXT("winner")));
        Winner=Names.IsValidIndex(Index)?Names[Index]->AsString():FString();
        Details=ReadData13(Base/(Key+TEXT(".json")));
        if (!Details||!ReadObjects())
        {
            UE_LOG(LogTemp,Error,TEXT("V13 unreadable show data %s"),*Kind);Clear();return;
        }
        Title=Details->GetStringField(TEXT("title"));Rule=Details->GetStringField(TEXT("rule"));
        bPlaying=true;
        UE_LOG(LogTemp,Display,TEXT("V13 %s | %d objects | %d frames"),*Kind,Objects.Num(),Count);
    }
    void PlayAudio(float T)
    {
        if(bPlatformV5)return; // Existing platform output remains the sole audio owner.
        bAudio=true;
        if (bProof) return;
        TArray<uint8> Bytes;
        if(!FFileHelper::LoadFileToArray(Bytes,*(Base/(Key+TEXT(".wav"))))) return;
        int32 Skip=44+FMath::Max(0,FMath::RoundToInt(T*48000.f))*4;
        if (Skip>=Bytes.Num()||FMemory::Memcmp(Bytes.GetData()+36,"data",4)) return;
        USoundWaveProcedural* Sound=NewObject<USoundWaveProcedural>();
        Sound->SetSampleRate(48000);Sound->NumChannels=2;
        Sound->Duration=(Bytes.Num()-Skip)/192000.f;
        Sound->bLooping=false;
        Sound->QueueAudio(Bytes.GetData()+Skip,Bytes.Num()-Skip);
        Music=UGameplayStatics::SpawnSound2D(W,Sound);
    }
    void View(float T)
    {
        float U=T-10.f,Post=U-Duration;
        bool Game=bPlaying&&(Kind==TEXT("plingo")||Kind==TEXT("stack")||Kind==TEXT("wheel")||Kind==TEXT("race")||
            Kind==TEXT("case")||Kind==TEXT("midnight")||Kind==TEXT("pusher"));
        FVector P(-1510.,38.*FMath::Sin(Global*.22f),365.),A(95.,0.,315.);
        float Fov=64.f;
        if (Game)
        {
            float Near=Ease13((T-6.1f)/3.7f)*(1.f-Ease13((Post-2.4f)/3.5f));
            const float Deck=Kind==TEXT("pusher")?152.f:Kind==TEXT("case")?77.f:0.f;
            A=FMath::Lerp(A,FVector(-337.,-41.,244.),Near);
            P=FMath::Lerp(P,FVector(-1188.-27.*FMath::Sin(.39*T),-86.+58.*FMath::Sin(.25*T),350.+Deck),Near);
            Fov-=6.f*Near;
            if (T>1.8f&&T<5.f)
            {
                P=FVector(-980.,-165.,232.); A=FVector(-48.,-199.,169.); Fov=44.f;
            }
        }
        else if(bPlaying&&Kind==TEXT("ball"))
        {
            float Blend=Ease13((T-.15f)/3.6f);
            P=FMath::Lerp(FVector(-777.,-361.,308.),FVector(-1085.,-20.,241.),Blend);
            A=FMath::Lerp(FVector(-103.,-460.,228.),FVector(-180.,-8.,213.),Blend);Fov=47;
        }
        else if (bPlaying){P=FVector(-800.,-80.,234.);A=FVector(37.,-44.,198.);Fov=36.f;}
        // Open up after the reveal so the host, rear sign and the winning cue
        // share the frame. The close camera for the running game stays intact.
        const bool bBall=Kind==TEXT("ball");
        if(bPlaying && (bBall || Kind==TEXT("bingo") || (Game && Post>=0.f)))
        {
            const float Open=Game ? Ease13(Post/1.6f) :
                bBall ? Ease13((T-3.45f)/1.20f) : Ease13((T-.5f)/1.2f);
            const float Return=Game ? Ease13((Post-6.f)/3.f) : Ease13((T-Length+1.6f)/1.6f);
            const float S=Game ? Open*(1.f-Return) : Open;
            P=FMath::Lerp(P,FVector(-1460.,0.,355.),S);
            A=FMath::Lerp(A,FVector(95.,0.,386.),S);
            Fov=FMath::Lerp(Fov,54.f,S);
            if(!Game)
            {
                P=FMath::Lerp(P,FVector(-1510.,38.*FMath::Sin(Global*.22f),365.),Return);
                A=FMath::Lerp(A,FVector(95.,0.,315.),Return);
                Fov=FMath::Lerp(Fov,64.f,Return);
            }
        }
        #include "V22Camera.inl"
        Camera->SetActorLocationAndRotation(P,(A-P).Rotation());
        Camera->GetCameraComponent()->SetFieldOfView(Fov);
        if (!bPlaying) return;
        AV13Titels* H=Cast<AV13Titels>(Player->GetHUD());if(!H)return;
        if(V22)
        {
            H->bGroot=true; H->Midden.Empty();H->Boven.Empty();H->Onder.Empty();
            if(Kind==TEXT("opening")||Kind==TEXT("intro"))return;
            if(Kind==TEXT("finale"))
            {
                if(T>=3 && T<8){H->Boven=TEXT("HOOFDPRIJS");H->Midden=Winner;H->Onder=Active->GetObjectField(TEXT("prize"))->GetStringField(TEXT("title"));}
                return;
            }
            if(Kind==TEXT("prize")||Kind==TEXT("caller")||Kind==TEXT("gallery"))return;
            if(Kind==TEXT("beach"))
            {
                H->bGroot=false;H->Boven=TEXT("DUINDORP");
                H->Midden=bOutage?TEXT("Terug in de studio"):TEXT("Strand  /  proefbeeld");return;
            }
            if(Transport==TEXT("held") && Game)
            {H->bGroot=false;H->Boven=Title;H->Midden=TEXT("De ontknoping");return;}
            if(Game && bLiveFinal && Post>=0.f){H->bGroot=false;H->Boven=Title;H->Midden=TEXT("De hoofdprijs");return;}
        }
        H->bGroot=!Game||U<0||Post>=0;
        if (Game&&U<0) { H->Boven=TEXT("DUBBELE BINGO");H->Midden=Title;H->Onder=Rule; }
        else if (Game&&Post<0)
        {
            const auto& Text=Details->GetArrayField(TEXT("frames"));
            int32 Slot=FMath::Clamp(Frame/6,0,Text.Num()-1);
            if(!Text.IsValidIndex(Slot))return;
            H->Boven=Title+FString::Printf(TEXT("    %d s"),FMath::CeilToInt(-Post));
            H->Midden=Text[Slot]->AsObject()->GetStringField(TEXT("phase"));
            H->Onder=Text[Slot]->AsObject()->GetStringField(TEXT("names"));
        }
        else if (Game||Kind==TEXT("bingo"))
        {
            H->Boven=Game?Title:FString(TEXT("BINGO!"));
            H->Midden=Game?(Post<6?Winner:FString()):(T>1?Winner:FString(TEXT("Bingo!")));
            H->Onder=Game||T>1?TEXT("Gefeliciteerd!"):TEXT("");
        }
        else
        {
            H->Boven=bReplay?FString(TEXT("HERHALING")):VlampieCustom::Title();H->Onder.Empty();
            if(Kind==TEXT("ball")&&T>=3.5f&&!Balls.IsEmpty()&&Balls.Last()>=1&&Balls.Last()<=75)
            {
                H->Boven=bReplay?TEXT("HERHALING"):TEXT("GETROKKEN BAL");
                H->Midden=FString::Printf(TEXT("%c  %d"),TEXT("BINGO")[(Balls.Last()-1)/15],Balls.Last());
            }
            else H->Midden=Kind==TEXT("ball")?FString():Title;
        }
    }
    void Tick(float Dt)
    {
        if (!bReady||!Player.IsValid()||!Camera.IsValid()) return;
        if(bPlatformV5){TickPlatformV5(Dt);return;}
        if (Film.bRecord) {Film.Tick(Base,Camera.Get(),Sign,Host,Board,Draw);return;}
        if(V22){Tick22(Dt);return;}
        Global+=Dt;double Now=Time13();float T=0.f;
        if(bProof)
        {
            if(!bPlaying)
            {
                if (++PF>=Schedule.Num()) {UE_LOG(LogTemp,Display,TEXT("V13 PROOF COMPLETE"));bReady=false;FPlatformMisc::RequestExit(false);return;}
                Load(Schedule[PF]);Shot=Warm=0; if(!bPlaying)return;
            }
            const auto& Marks=Active->GetArrayField(TEXT("proof"));
            if(!Marks.IsValidIndex(Shot)){Clear();return;}
            T=Marks[Shot]->AsNumber();
            if (++Warm==28)
            {
                const FString Filename=Base/FString::Printf(TEXT("proof-%s-%02d.png"),*Kind,Shot);
                FScreenshotRequest::RequestScreenshot(Filename,false,false);
            }
            if (Warm>=32&&!FScreenshotRequest::IsScreenshotRequested()) {++Shot;Warm=0;}
        }
        else
        {
            if (Now>=NextRead)
            {
                NextRead=Now+.25;
                const FString LightFile=Base/TEXT("v14-light.json");
                if(FPaths::FileExists(LightFile))
                {
                    const auto Lighting=ReadData13(LightFile);
                    FString Name;
                    if(Lighting && Lighting->TryGetStringField(TEXT("mode"),Name)) Sign.SetMode(Name,Global);
                }
                else Sign.SetMode(TEXT("auto"),Global);
                const FString File=Base/TEXT("current.json");
                if(FPaths::FileExists(File))
                {
                    auto D=ReadData13(File);
                    if (D&&D->GetStringField(TEXT("file"))!=Key) Load(D);
                }
            }
            T=float(Time13()-Start);
            if (bPlaying&&T>=Length){Board.Set(Balls);Clear();}
        }
        Sign.Tick(Global,Kind,bPlaying&&T>=0.f,T,Length,Duration);
        if(bPlaying&&T>=0.f)
        {
            if (!bAudio) PlayAudio(T);
            if(!Advance(FMath::Clamp(FMath::FloorToInt(T*30.f),0,Count-1))) {Clear();return;}
            Host.Pose(Global,Pose[0],Pose[1],Pose[2],Pose[3],Pose[4]>.5f,Pose[5]);
            if (Kind==TEXT("ball")&&T>=3.5f) Board.Set(Balls);
            Board.Tick(Global,Pose[1]);
            Draw.Tick(Kind==TEXT("ball")?T:10.f,Balls.IsEmpty()?0:Balls.Last());
            View(T);
        }
        else
        {
            Host.Pose(Global,0,0,.26f,0,false,0);Board.Tick(Global,0.f);
            const auto& Set=bPlaying?Before:Balls;
            Draw.Tick(10.f,Set.IsEmpty()?0:Set.Last());
            bool Pending=bPlaying;bPlaying=false;View(0.f);bPlaying=Pending;
        }
    }
};
void UV13Regie::Tick(float dt)
{
    UWorld* W=GetWorld();if(!W||!W->HasBegunPlay())return;
    if(!Studio)
    {
        APlayerController* PC=W->GetFirstPlayerController();
        if(!PC||!PC->IsLocalController()||!W->GetMapName().EndsWith(TEXT("L_StudioV4"))) return;
        Studio=new FStudioV13();Studio->Begin(W,PC);
    }
    Studio->Tick(dt);
}
void UV13Regie::Deinitialize()
{
    if(Studio){Studio->Close();delete Studio;Studio=nullptr;}
    Super::Deinitialize();
}
