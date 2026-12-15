#pragma once
#include "CoreMinimal.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformProcess.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "UnrealClient.h"
#include "V14Sign.h"
#include "FHouding.h"
#include "FBord.h"
#include "FTrekking.h"

// Optional, deterministic local output only. No submitted bingo claims,
// current.json, wall clock or operator commands are read during this shoot.
struct FV14Film
{
    const bool bPromo=FParse::Param(FCommandLine::Get(),TEXT("V15Promo"));
    bool bReview=bPromo && FParse::Param(FCommandLine::Get(),TEXT("V15Review"));
    bool bAnnounced=false;
    void PromoTick(const FString& Base,ACameraActor* Cam,FV14Sign& Sign,FHouding& Host,FBord& Board,FTrekking& Draw)
    {
        static constexpr int32 Picks[9]={39,86,147,216,267,349,394,446,521};
        if(bReview && Index>=9)
        {
            if(!bAnnounced){UE_LOG(LogTemp,Display,TEXT("V15 REVIEW READY 9"));bAnnounced=true;}
            FPlatformProcess::Sleep(.10f);
            IFileManager& Files=IFileManager::Get();
            const FString Next=Base/TEXT("continue.txt");
            const FString Again=Base/TEXT("review.txt");
            if(!Files.FileExists(*Next) && !Files.FileExists(*Again))return;
            bReview=!Files.FileExists(*Next);
            if(!Files.Delete(bReview ? *Again : *Next))return;
            Sign.Tune();
            Index=0;Settle=0;bAnnounced=false;
        }
        if(Index>=600)
        {
            UE_LOG(LogTemp,Display,TEXT("V15 CAPTURE COMPLETE 600"));
            bComplete=true;
            FPlatformMisc::RequestExit(false);
            return;
        }
        const int32 F=bReview?Picks[Index]:Index;
        const int32 K=FMath::Min(8,F/60);
        const double T=F/30.;
        const float Sec=float(T);
        const double X=(F-60*K)/(K==8?119.:59.);
        const double U=.66*X+.34*X*X*(3.-2.*X);
        auto S=[](double W){W=FMath::Clamp(W,0.,1.);return W*W*(3.-2.*W);};
        if(Index==0 && Settle==0) IFileManager::Get().MakeDirectory(*Base,true);
        const bool bOpening=F<60;
        const TCHAR* Mode=(F<7)?TEXT("off"):(bOpening || (F>=180 && F<360) || (F>=420 && F<476))?TEXT("chase"):
            (F>=360 && F<420)?TEXT("blink"):TEXT("steady");
        Sign.SetMode(Mode,bReview || !Index?Sec-1.f:Sec);
        Sign.LightLevel(float(.21+.79*S((T-.1)/1.3)));
        Sign.Tick(Sec,TEXT(""),false,0.f,0.f,0.f);
        const float Party=float(S((T-11.52)/.51)*(1.-S((T-16.3)/2.9)));
        const float Welcome=float(.32*S((T-3.74)/.56)*(1.-S((T-5.20)/.63)));
        Host.Pose(Sec+.35f,0.f,Party+Welcome,.075f+.23f*Party,0.f,false,0.f);
        if(F<335) Board.Set(TArray<int32>{7,62,54,27});
        else Board.Set(TArray<int32>{7,62,54,27,31});
        if(!bReview) Board.Tick(Sec,Party);
        if(F<180)Draw.Tick(10.f,27);
        else Draw.Tick(Sec-6.f,31);
        FVector P,A;
        double Lens=60.;
        const auto Mix=[U](FVector Start,FVector End){return FMath::Lerp(Start,End,U);};
        switch(K)
        {
            case 0:
                P=Mix(FVector(525.,-260.,533.),FVector(505.,112.,559.));
                A=Mix(FVector(858.,-47.,588.),FVector(858.,14.,590.));Lens=34.+7.*U;break;
            case 1:
                P=Mix(FVector(-1605.,-274.,486.),FVector(-1475.,-39.,327.));
                A=Mix(FVector(115.,-35.,340.),FVector(95.,-3.,365.));Lens=62.-4.*U;break;
            case 2:
                P=Mix(FVector(-735.,96.,213.),FVector(-659.,-93.,217.));
                A=Mix(FVector(60.,-52.,192.),FVector(59.,-53.,198.));Lens=28.-3.2*U;break;
            case 3:
                P=Mix(FVector(-644.,-316.,266.),FVector(-556.,-546.,296.));
                A=Mix(FVector(25.,-467.,222.),FVector(24.,-467.,253.));Lens=45.-6.*U;break;
            case 4:
                P=Mix(FVector(-302.,-635.,344.),FVector(-302.,-479.,412.));
                A=Mix(FVector(30.,-470.,266.),FVector(30.,-466.,263.));Lens=39.+7.*U;break;
            case 5:
                P=Mix(FVector(-488.,106.,120.),FVector(-455.,-33.,103.));
                A=Mix(FVector(-150.,0.,99.),FVector(-150.,0.,98.));Lens=32.-3.*U;break;
            case 6:
                P=Mix(FVector(-737.,-145.,201.),FVector(-889.,78.,234.));
                A=Mix(FVector(66.,-55.,204.),FVector(40.,-29.,187.));Lens=25.+10.*U;break;
            case 7:
                P=Mix(FVector(-259.,242.,594.),FVector(-198.,-153.,663.));
                A=Mix(FVector(852.,16.,693.),FVector(853.,-12.,696.));Lens=60.-1.*U;break;
            default:
                P=Mix(FVector(-1391.,-111.,293.),FVector(-1691.,113.,390.));
                A=Mix(FVector(100.,-16.,380.),FVector(90.,11.,343.));Lens=58.+5.*U;break;
        }
        A.Y+=Sign.Shot[K][0]; A.Z+=Sign.Shot[K][1]; P.X+=Sign.Shot[K][2]; Lens*=Sign.Shot[K][3];
        Cam->SetActorLocationAndRotation(P,(A-P).Rotation());
        Cam->GetCameraComponent()->SetFieldOfView(float(Lens));
        const int32 FramesToSettle=Index==0 ? 58 : bReview ? 19 : F%60==0 && F<=480 ? 9 : 1;
        if(++Settle < FramesToSettle) return;
        const FString FileName=Base/(bReview?FString::Printf(TEXT("preview-%04d.png"),Index):FString::Printf(TEXT("film-%04d.png"),Index));
        FScreenshotRequest::RequestScreenshot(FileName,false,false);
        if(Index%30==0 || bReview)UE_LOG(LogTemp,Display,TEXT("V15 FRAME %d | %s | shot %d"),Index,Mode,K);
        ++Index;Settle=0;
    }

    const bool bStills=FParse::Param(FCommandLine::Get(),TEXT("V14Stills"));
    const bool bRecord=bPromo || bStills || FParse::Param(FCommandLine::Get(),TEXT("V14Film"));
    int32 Index=0,Settle=0;
    bool bComplete=false;
    void Tick(const FString& Base,ACameraActor* Cam,FV14Sign& Sign,FHouding& Host,FBord& Board,FTrekking& Draw)
    {
        if (bComplete || FScreenshotRequest::IsScreenshotRequested()) return;
        if(bPromo){ PromoTick(Base,Cam,Sign,Host,Board,Draw);return; }
        static constexpr int32 Stills[6]={0,100,158,240,255,353};
        if(Index >= (bStills ? 6 : 360))
        {
            UE_LOG(LogTemp,Display,TEXT("V14 CAPTURE COMPLETE %d"),Index);
            bComplete=true;
            FPlatformMisc::RequestExit(false);
            return;
        }
        if(!Index && !Settle)
        {
            IFileManager::Get().MakeDirectory(*Base,true);
            Board.Set(TArray<int32>{7,62,54,27,31});
        }
        const float Sec=(bStills ? Stills[Index] : Index)/30.f;
        const TCHAR* Mode=(Sec<3.f || Sec>=10.f) ? TEXT("steady") : Sec<7.f ? TEXT("chase") : TEXT("blink");
        Sign.SetMode(Mode,bStills ? Sec-1.f : Sec);
        // A still is a hard cut. Allow the bulb's crossfade to finish.
        Sign.Tick(Sec,TEXT(""),false,0.f,0.f,0.f);
        Host.Pose(Sec,0.f,0.f,.04f,0.f,false,0.f);
        Board.Tick(Sec,0.f);
        Draw.Tick(10.f,31);
        auto Curve=[](double V){V=FMath::Clamp(V,0.,1.);return V*V*(3.-2.*V);};
        const double Zoom=Curve((Sec-.8)/3.35)*(1.-Curve((Sec-8.05)/3.65));
        const double Drift=Curve((Sec-1.)/9.50);
        const FVector Wide(-1520.,-80.+160.*Drift,335.);
        const FVector Near(-295.+83.*Zoom,-226.+454.*Drift,590.+69.*Drift);
        const FVector P=FMath::Lerp(Wide,Near,Zoom);
        const FVector A=FMath::Lerp(FVector(130.,0.,361.),FVector(850.,0.,693.),Zoom);
        Cam->SetActorLocationAndRotation(P,(A-P).Rotation());
        Cam->GetCameraComponent()->SetFieldOfView(60.f-2.25f*float(Zoom));
        if(++Settle < (Index==0 ? 80 : bStills ? 28 : 1)) return;
        const FString FileName=Base/FString::Printf(TEXT("film-%04d.png"),Index);
        FScreenshotRequest::RequestScreenshot(FileName,false,false);
        if(Index%30==0 || bStills) UE_LOG(LogTemp,Display,TEXT("V14 FRAME %d"),Index);
        ++Index;Settle=0;
    }
};
