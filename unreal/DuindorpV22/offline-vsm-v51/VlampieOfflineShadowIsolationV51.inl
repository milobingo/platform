// Included inside a SEPARATE offline FStudioV13 candidate, never the B5 runtime.
// The platform IPC reader is used only with a non-platform local binding.
    struct FOfflineShadowOriginalV51
    {
        TWeakObjectPtr<UObject> Component;
        FString Path,Class;
        bool Original=false,Light=false;
    };
    TArray<FOfflineShadowOriginalV51> OfflineShadowOriginalV51;
    FString OfflineShadowGroupV51=TEXT("baseline"),OfflineShadowControlHashV51;
    int64 OfflineShadowSequenceV51=0;
    int32 OfflineShadowRestoredV51=0;

    bool OfflineShadowValueV51(const FOfflineShadowOriginalV51& Item) const
    {
        if(!Item.Component.IsValid())return Item.Original;
        if(Item.Light)return DiagnosticBoolV51(Item.Component.Get(),TEXT("CastShadows"));
        return Cast<UStaticMeshComponent>(Item.Component.Get())->CastShadow;
    }
    void SetOfflineShadowValueV51(const FOfflineShadowOriginalV51& Item,bool Value)
    {
        if(!Item.Component.IsValid())return;
        if(Item.Light)Cast<ULightComponent>(Item.Component.Get())->SetCastShadows(Value);
        else Cast<UStaticMeshComponent>(Item.Component.Get())->SetCastShadow(Value);
    }
    void RestoreOfflineShadowIsolationV51()
    {
        OfflineShadowRestoredV51=0;
        for(const auto& Item:OfflineShadowOriginalV51)
            if(Item.Component.IsValid()&&OfflineShadowValueV51(Item)!=Item.Original)
            {SetOfflineShadowValueV51(Item,Item.Original);++OfflineShadowRestoredV51;}
        OfflineShadowGroupV51=TEXT("baseline");
    }
    bool OfflineShadowContextV51() const
    {
        if(!FParse::Param(FCommandLine::Get(),TEXT("VlampieV51OfflineDiagnostic"))||
           !FParse::Param(FCommandLine::Get(),TEXT("VlampieV51OfflineShadowControl"))||
           FParse::Param(FCommandLine::Get(),TEXT("VlampiePrivateBroadcastV5"))||
           !bPlatformV5||!PlatformPacket||PlatformError||PlatformExpires<=Time13()||PlatformProgrammeSource!=TEXT("2d")||
           PlatformPacket->Values.Contains(TEXT("privateBroadcast")))return false;
        FString Legacy,Environment,Profile;bool Local=false;
        if(FParse::Value(FCommandLine::Get(),TEXT("VlampieV51ShadowDiagnosticGroup="),Legacy)||
           !PlatformPacket->TryGetStringField(TEXT("environment"),Environment)||Environment!=TEXT("offline-vsm-only")||
           !PlatformPacket->TryGetStringField(TEXT("offlineDiagnostic"),Profile)||Profile!=TEXT("v51-shadow-isolation")||
           !PlatformPacket->TryGetBoolField(TEXT("noPlatformAuthority"),Local)||!Local)return false;
        if(PlatformDirectory!=TEXT("/tmp/vlampie-v51-video-vsm-isolation-2u-20261217/ipc")&&
           PlatformDirectory!=TEXT("/tmp/vlampie-v51-video-vsm-isolation-32u-20261217/ipc"))return false;
#if PLATFORM_LINUX
        struct stat St{};FTCHARToUTF8 Directory(*PlatformDirectory);char Canonical[4096];
        return getuid()==1000&&lstat(Directory.Get(),&St)==0&&S_ISDIR(St.st_mode)&&
            (St.st_mode&0777)==0700&&St.st_uid==getuid()&&realpath(Directory.Get(),Canonical)&&
            PlatformDirectory==UTF8_TO_TCHAR(Canonical);
#else
        return false;
#endif
    }
    void SnapshotOfflineShadowComponentsV51()
    {
        for(TActorIterator<AActor> It(W);It;++It)
        {
            TInlineComponentArray<UActorComponent*> Parts;It->GetComponents(Parts);
            for(auto* Part:Parts)
            {
                auto* Light=Cast<ULightComponent>(Part);auto* Mesh=Cast<UStaticMeshComponent>(Part);
                if((!Light&&!Mesh)||!Part->IsRegistered()||OfflineShadowOriginalV51.ContainsByPredicate(
                    [Part](const FOfflineShadowOriginalV51& Item){return Item.Component.Get()==Part;}))continue;
                FOfflineShadowOriginalV51 Item;Item.Component=Part;Item.Path=Part->GetPathName();
                Item.Class=Part->GetClass()->GetName();Item.Light=Light!=nullptr;
                Item.Original=Light?DiagnosticBoolV51(Light,TEXT("CastShadows")):Mesh->CastShadow;
                OfflineShadowOriginalV51.Add(MoveTemp(Item));
            }
        }
    }
    void OfflineShadowReceiptV51(const FString& Status)
    {
        FDict Receipt=MakeShared<FJsonObject>();TArray<FString> Originals,Current;TArray<TSharedPtr<FJsonValue>> Changed;
        for(const auto& Item:OfflineShadowOriginalV51)if(Item.Component.IsValid())
        {
            const bool Value=OfflineShadowValueV51(Item);
            Originals.Add(Item.Path+(Item.Original?TEXT("|1"):TEXT("|0")));
            Current.Add(Item.Path+(Value?TEXT("|1"):TEXT("|0")));
            if(Value!=Item.Original)Changed.Add(MakeShared<FJsonValueString>(Item.Path));
        }
        Originals.Sort();Current.Sort();
        auto Hash=[this](const TArray<FString>& Values)
        {const FString Joined=FString::Join(Values,TEXT("\n"));FTCHARToUTF8 Utf8(*Joined);TArray<uint8> Bytes;
         Bytes.Append(reinterpret_cast<const uint8*>(Utf8.Get()),Utf8.Length());return PlatformSHA256(Bytes);};
        Receipt->SetNumberField(TEXT("version"),1);Receipt->SetStringField(TEXT("profile"),TEXT("local-offline-vsm-isolation"));
        Receipt->SetStringField(TEXT("status"),Status);Receipt->SetStringField(TEXT("group"),OfflineShadowGroupV51);
        Receipt->SetNumberField(TEXT("sequence"),double(OfflineShadowSequenceV51));
        Receipt->SetNumberField(TEXT("at"),Time13()*1000.);Receipt->SetStringField(TEXT("sessionId"),PlatformSession);
        Receipt->SetStringField(TEXT("nativeBuildSha256"),PlatformNativeBuildHash);
        Receipt->SetStringField(TEXT("originalFlagsSha256"),Hash(Originals));Receipt->SetStringField(TEXT("currentFlagsSha256"),Hash(Current));
        Receipt->SetArrayField(TEXT("changedComponents"),Changed);Receipt->SetNumberField(TEXT("restoredComponents"),OfflineShadowRestoredV51);
        Receipt->SetBoolField(TEXT("platformAuthority"),false);Receipt->SetBoolField(TEXT("audio"),false);
        FString Raw;FJsonSerializer::Serialize(Receipt,TJsonWriterFactory<>::Create(&Raw));
        const FString Temp=PlatformDirectory/TEXT("vsm-shadow-response-v51.json.tmp");
        if(FFileHelper::SaveStringToFile(Raw,*Temp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
            IFileManager::Get().Move(*(PlatformDirectory/TEXT("vsm-shadow-response-v51.json")),*Temp,true);
    }
    void TickOfflineShadowIsolationV51()
    {
        // A lost local context restores saved flags. It never keeps a group off.
        if(!OfflineShadowContextV51())
        {const bool WasOffline=OfflineShadowOriginalV51.Num()>0;RestoreOfflineShadowIsolationV51();
         if(WasOffline)OfflineShadowReceiptV51(TEXT("restored-context-lost"));return;}
        const FString File=PlatformDirectory/TEXT("vsm-shadow-control-v51.json");bool Private=false;
#if PLATFORM_LINUX
        struct stat St{};FTCHARToUTF8 Filename(*File);
        Private=lstat(Filename.Get(),&St)==0&&S_ISREG(St.st_mode)&&(St.st_mode&0777)==0600&&St.st_uid==getuid()&&St.st_size>=2&&St.st_size<=2048;
#endif
        const FDict Control=Private?ReadPlatformV5(TEXT("vsm-shadow-control-v51.json")):nullptr;
        double Version=0,Sequence=0,Expiry=0;FString Profile,Group,Session,Build;
        const double Now=Time13()*1000.;
        const bool Valid=Control&&Control->Values.Num()==7&&Control->TryGetNumberField(TEXT("version"),Version)&&Version==1&&
            Control->TryGetStringField(TEXT("profile"),Profile)&&Profile==TEXT("local-offline-vsm-isolation")&&
            Control->TryGetNumberField(TEXT("sequence"),Sequence)&&FMath::IsFinite(Sequence)&&Sequence>=1&&Sequence<=9007199254740991.&&FMath::FloorToDouble(Sequence)==Sequence&&
            Control->TryGetStringField(TEXT("group"),Group)&&(Group==TEXT("baseline")||Group==TEXT("rect-lights")||Group==TEXT("static-studio"))&&
            Control->TryGetStringField(TEXT("sessionId"),Session)&&Session==PlatformSession&&
            Control->TryGetStringField(TEXT("nativeBuildSha256"),Build)&&Build==PlatformNativeBuildHash&&
            Control->TryGetNumberField(TEXT("expiresAt"),Expiry)&&FMath::IsFinite(Expiry)&&Expiry>Now&&Expiry<=Now+5000.;
        FString Encoded;if(Valid)FJsonSerializer::Serialize(Control,TJsonWriterFactory<>::Create(&Encoded));
        FTCHARToUTF8 Utf8(*Encoded);TArray<uint8> Bytes;Bytes.Append(reinterpret_cast<const uint8*>(Utf8.Get()),Utf8.Length());
        const FString ControlHash=PlatformSHA256(Bytes);
        if(!Valid||Sequence<OfflineShadowSequenceV51||(Sequence==OfflineShadowSequenceV51&&ControlHash!=OfflineShadowControlHashV51))
        {RestoreOfflineShadowIsolationV51();OfflineShadowReceiptV51(TEXT("restored-invalid-control"));return;}
        if(Sequence==OfflineShadowSequenceV51){OfflineShadowReceiptV51(TEXT("applied"));return;}
        SnapshotOfflineShadowComponentsV51();
        OfflineShadowRestoredV51=0;
        if(Group!=OfflineShadowGroupV51)RestoreOfflineShadowIsolationV51();
        for(const auto& Item:OfflineShadowOriginalV51)
            if(Item.Component.IsValid()&&Item.Original&&((Group==TEXT("rect-lights")&&Item.Class==TEXT("RectLightComponent"))||(Group==TEXT("static-studio")&&!Item.Light)))
                SetOfflineShadowValueV51(Item,false);
        OfflineShadowGroupV51=Group;OfflineShadowSequenceV51=int64(Sequence);OfflineShadowControlHashV51=ControlHash;
        OfflineShadowReceiptV51(TEXT("applied"));
    }
