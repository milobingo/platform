// Public call presentation only. The server owns choice, one-shot identity and
// live-call consent. Native never receives a guest track, name or AI prompt.
    TSet<FString> PlatformCallMagicSeen;
    FString PlatformCallMagicId,PlatformCallMagicChoice,PlatformCallMagicStatus=TEXT("idle");
    double PlatformCallMagicStartedAt=0,PlatformCallMagicDuration=0;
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
        if(!S->HasField(TEXT("callMagic"))||S->HasTypedField<EJson::Null>(TEXT("callMagic"))){PlatformCallMagicStatus=TEXT("idle");PlatformCallMagicId.Empty();return;}
        const FDict M=S->GetObjectField(TEXT("callMagic"));const FString Id=M->GetStringField(TEXT("magicId"));
        if(PlatformCallMagicSeen.Contains(Id))return;
        if(PlatformCallMagicSeen.Num()>=8192){PlatformCallMagicStatus=TEXT("deduplication-capacity");return;}
        PlatformCallMagicSeen.Add(Id);PlatformCallMagicId=Id;PlatformCallMagicChoice=M->GetStringField(TEXT("choice"));
        PlatformCallMagicStartedAt=M->GetNumberField(TEXT("startedAt"))/1000.;PlatformCallMagicDuration=M->GetNumberField(TEXT("durationMs"))/1000.;
        if(Recovery){PlatformCallMagicStatus=TEXT("recovered-without-replay");return;}
        // The V22 rig truly has sparks and confetti. It has no bubble actor.
        // Never relabel confetti as bubbles: the existing web programme renders
        // that choice; the native capability and receipt report the missing rig.
        PlatformCallMagicStatus=PlatformCallMagicChoice==TEXT("stars")?TEXT("native-sparks"):TEXT("missing-native-bubbles");
        UE_LOG(LogTemp,Display,TEXT("PLATFORMV51 CALL_MAGIC %s status=%s"),*Id,*PlatformCallMagicStatus);
    }
    bool PlatformCallStarsV51(double Now,bool Lost) const
    {return !Lost&&PlatformHold==TEXT("call")&&Now-PlatformReceived<=1.5&&PlatformCallMagicStatus==TEXT("native-sparks")&&Now>=PlatformCallMagicStartedAt&&Now<PlatformCallMagicStartedAt+FMath::Min(5.,PlatformCallMagicDuration);}
    FDict PlatformCallReceiptV51() const
    {
        FDict R=MakeShared<FJsonObject>();R->SetStringField(TEXT("magicId"),PlatformCallMagicId);R->SetStringField(TEXT("status"),PlatformCallMagicStatus);
        R->SetBoolField(TEXT("nativeStars"),true);R->SetBoolField(TEXT("nativeBubbles"),false);R->SetBoolField(TEXT("guestDoor"),false);R->SetBoolField(TEXT("guestActor"),false);R->SetBoolField(TEXT("localAudio"),false);return R;
    }
