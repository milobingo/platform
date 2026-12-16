// Public call presentation only. The server owns choice, one-shot identity and
// live-call consent. Native never receives a guest track, name or AI prompt.
    TSet<FString> PlatformCallMagicSeen;
    FString PlatformCallMagicId,PlatformCallMagicChoice,PlatformCallMagicStatus=TEXT("idle");
    double PlatformCallMagicStartedAt=0,PlatformCallMagicDuration=0;
    uint64 PlatformMagicApplications=0;
    TWeakObjectPtr<AActor> PlatformBubbleRoot;
    TArray<TWeakObjectPtr<UStaticMeshComponent>> PlatformBubbleComponents;
    int32 PlatformBubbleVisible=0;
    bool ValidatePlatformCallMagicV51(const FDict& S,double Now) const
    {
        if(!S->HasField(TEXT("callMagic"))||S->HasTypedField<EJson::Null>(TEXT("callMagic")))return true;
        const FDict* M=nullptr;FString Call,Id,Choice,Hold;double Version=0,StartedAtMs=0,DurationMs=0,Elapsed=0;bool Bound=false;
        if(!S->TryGetStringField(TEXT("hold"),Hold)||Hold!=TEXT("call")||!S->TryGetObjectField(TEXT("callMagic"),M)||!M||!M->IsValid()||(*M)->Values.Num()!=8||
           !(*M)->TryGetNumberField(TEXT("version"),Version)||Version!=1||!(*M)->TryGetStringField(TEXT("callId"),Call)||Call.Len()!=36||!(*M)->TryGetStringField(TEXT("magicId"),Id)||Id.Len()!=36||
           !(*M)->TryGetStringField(TEXT("choice"),Choice)||(Choice!=TEXT("stars")&&Choice!=TEXT("bubbles"))||!(*M)->TryGetBoolField(TEXT("boundToLiveCall"),Bound)||!Bound||
           !(*M)->TryGetNumberField(TEXT("startedAt"),StartedAtMs)||!(*M)->TryGetNumberField(TEXT("durationMs"),DurationMs)||!(*M)->TryGetNumberField(TEXT("elapsedMs"),Elapsed)||
           !FMath::IsFinite(StartedAtMs)||!FMath::IsFinite(Elapsed)||DurationMs!=(Choice==TEXT("stars")?9000:6000)||Elapsed<0||Elapsed>=DurationMs||StartedAtMs>Now*1000.+200.||FMath::Abs(Elapsed-(Now*1000.-StartedAtMs))>1500.)return false;
        return true;
    }
    void ApplyPlatformCallMagicV51(const FDict& S,double Now,bool Recovery)
    {
        if(!S->HasField(TEXT("callMagic"))||S->HasTypedField<EJson::Null>(TEXT("callMagic"))){PlatformCallMagicStatus=TEXT("idle");return;}
        const FDict M=S->GetObjectField(TEXT("callMagic"));const FString Id=M->GetStringField(TEXT("magicId"));
        if(PlatformCallMagicSeen.Contains(Id))return;
        if(PlatformCallMagicSeen.Num()>=8192){PlatformCallMagicStatus=TEXT("deduplication-capacity");return;}
        PlatformCallMagicSeen.Add(Id);PlatformCallMagicId=Id;PlatformCallMagicChoice=M->GetStringField(TEXT("choice"));
        PlatformCallMagicStartedAt=M->GetNumberField(TEXT("startedAt"))/1000.;PlatformCallMagicDuration=M->GetNumberField(TEXT("durationMs"))/1000.;
        if(Recovery){PlatformCallMagicStatus=TEXT("recovered-without-replay");return;}
        ++PlatformMagicApplications;
        PlatformCallMagicStatus=PlatformCallMagicChoice==TEXT("stars")?TEXT("native-sparks"):
            PlatformBubbleRoot.IsValid()?TEXT("native-bubbles"):TEXT("missing-native-bubble-material");
        UE_LOG(LogTemp,Display,TEXT("PLATFORMV51 CALL_MAGIC %s status=%s"),*Id,*PlatformCallMagicStatus);
    }
    bool PlatformCallStarsV51(double Now,bool Lost) const
    {return !Lost&&PlatformHold==TEXT("call")&&Now-PlatformReceived<=1.5&&PlatformCallMagicStatus==TEXT("native-sparks")&&Now>=PlatformCallMagicStartedAt&&Now<PlatformCallMagicStartedAt+PlatformCallMagicDuration;}
    FDict PlatformCallReceiptV51() const
    {
        FDict R=MakeShared<FJsonObject>();R->SetStringField(TEXT("magicId"),PlatformCallMagicId);R->SetStringField(TEXT("status"),PlatformCallMagicStatus);R->SetStringField(TEXT("choice"),PlatformCallMagicChoice);
        R->SetNumberField(TEXT("visibleBubbleComponents"),PlatformBubbleVisible);R->SetNumberField(TEXT("effectApplications"),double(PlatformMagicApplications));
        R->SetBoolField(TEXT("nativeStars"),true);R->SetBoolField(TEXT("nativeBubbles"),PlatformBubbleRoot.IsValid());R->SetBoolField(TEXT("guestDoor"),false);R->SetBoolField(TEXT("guestActor"),false);R->SetBoolField(TEXT("localAudio"),false);return R;
    }

    void InitPlatformCallBubblesV51()
    {
        auto* Sphere=LoadObject<UStaticMesh>(nullptr,TEXT("/Engine/BasicShapes/Sphere.Sphere"));
        auto* Glass=LoadObject<UMaterialInterface>(nullptr,TEXT("/Game/DuindorpLive/V51/M_BubbleGlass.M_BubbleGlass"));
        if(!Sphere||!Glass)return;
        auto* Owner=W->SpawnActor<AActor>();if(!Owner)return;PlatformBubbleRoot=Owner;
        for(int32 I=0;I<24;++I)
        {
            auto* C=NewObject<UStaticMeshComponent>(Owner);C->SetMobility(EComponentMobility::Movable);C->SetStaticMesh(Sphere);
            C->SetCastShadow(false);C->SetCollisionEnabled(ECollisionEnabled::NoCollision);C->SetCanEverAffectNavigation(false);
            if(I==0)Owner->SetRootComponent(C);else C->SetupAttachment(Owner->GetRootComponent());
            auto* M=UMaterialInstanceDynamic::Create(Glass,C);if(M){M->SetVectorParameterValue(TEXT("BubbleTint"),I%3==0?FLinearColor(.35f,.83f,1.f):I%3==1?FLinearColor(1.f,.52f,.83f):FLinearColor(.78f,.7f,1.f));C->SetMaterial(0,M);}
            C->SetVisibility(false);C->RegisterComponent();PlatformBubbleComponents.Add(C);
        }
    }
    void TickPlatformCallBubblesV51(double Now,bool Lost)
    {
        const bool BubblesActive=!Lost&&PlatformHold==TEXT("call")&&Now-PlatformReceived<=1.5&&PlatformCallMagicStatus==TEXT("native-bubbles")&&Now>=PlatformCallMagicStartedAt&&Now<PlatformCallMagicStartedAt+PlatformCallMagicDuration;
        PlatformBubbleVisible=0;const float Elapsed=float(Now-PlatformCallMagicStartedAt);
        for(int32 I=0;I<PlatformBubbleComponents.Num();++I)if(auto* C=PlatformBubbleComponents[I].Get())
        {
            const float Delay=FMath::Frac(.618034f*I)*1.5f,Age=Elapsed-Delay;
            const bool Shown=BubblesActive&&Age>=0.f&&Age<4.5f;
            if(Shown)
            {
                const float Seed=I*2.399963f,Radius=8.f+17.f*FMath::Frac(I*.41421356f),Scale=Radius/50.f*FMath::Min(1.f,Age*4.f)*FMath::Min(1.f,(4.5f-Age)*3.f);
                C->SetWorldLocation(FVector(-280.f+510.f*FMath::Frac(I*.75487766f)+18.f*FMath::Sin(Seed+Age),-430.f+860.f*FMath::Frac(I*.56984029f)+24.f*FMath::Cos(Seed+Age*.7f),90.f+Age*(70.f+35.f*FMath::Frac(I*.37f))));
                C->SetWorldScale3D(FVector(Scale,Scale*(1.f+.035f*FMath::Sin(Seed+Age*2.f)),Scale));++PlatformBubbleVisible;
            }
            C->SetVisibility(Shown);
        }
    }
    void StopPlatformCallBubblesV51()
    {if(PlatformBubbleRoot.IsValid())PlatformBubbleRoot->Destroy();PlatformBubbleRoot.Reset();PlatformBubbleComponents.Reset();PlatformBubbleVisible=0;}
