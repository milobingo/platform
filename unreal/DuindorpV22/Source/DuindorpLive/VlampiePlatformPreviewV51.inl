// Independent, silent moving Preview. The programme ACameraActor and backbuffer
// are never borrowed or changed: PREPARE can therefore run while Program is live.
    TWeakObjectPtr<ASceneCapture2D> PlatformPreviewActor;
    TStrongObjectPtr<UTextureRenderTarget2D> PlatformPreviewTarget;
    TSharedPtr<FVlampiePlatformCaptureV5,ESPMode::ThreadSafe> PlatformPreviewCapture;
    double PlatformPreviewSampleAt=-100,PlatformInventoryAt=-100;
    TSet<FString> PlatformShadowDiagnosticChanged;
    int64 PlatformPreviewSamples=0;
    bool InitPlatformPreviewV51()
    {
        FString Argument;if(!FParse::Value(FCommandLine::Get(),TEXT("VlampiePlatformPreviewCaptureDirectory="),Argument))return true;
        PlatformPreviewCapture=FVlampiePlatformCaptureV5::Start(PlatformDirectory,PlatformNativeBuildHash,true);
        if(!PlatformPreviewCapture)return false;
        PlatformPreviewActor=W->SpawnActor<ASceneCapture2D>();if(!PlatformPreviewActor.IsValid())return false;
        PlatformPreviewTarget.Reset(NewObject<UTextureRenderTarget2D>(PlatformPreviewActor.Get()));
        PlatformPreviewTarget->InitCustomFormat(640,360,PF_B8G8R8A8,false);
        PlatformPreviewTarget->TargetGamma=2.2f;PlatformPreviewTarget->UpdateResourceImmediate(true);
        auto* C=PlatformPreviewActor->GetCaptureComponent2D();
        C->TextureTarget=PlatformPreviewTarget.Get();C->CaptureSource=ESceneCaptureSource::SCS_FinalColorLDR;
        C->bCaptureEveryFrame=false;C->bCaptureOnMovement=false;C->bAlwaysPersistRenderingState=true;
        C->bRenderInMainRenderer=false;C->bMainViewCamera=false;C->bMainViewResolution=false;
        C->PostProcessSettings=Camera->GetCameraComponent()->PostProcessSettings;
        C->PostProcessBlendWeight=Camera->GetCameraComponent()->PostProcessBlendWeight;
        UE_LOG(LogTemp,Display,TEXT("PLATFORMV51 independent moving Preview: 640x360 final colour, full lighting, silent, no programme camera writes."));
        return true;
    }
    void StopPlatformPreviewV51()
    {
        if(PlatformPreviewCapture){PlatformPreviewCapture->Stop();PlatformPreviewCapture.Reset();}
        if(PlatformPreviewActor.IsValid())PlatformPreviewActor->Destroy();
        PlatformPreviewActor.Reset();PlatformPreviewTarget.Reset();
    }
    void PreviewPoseV51(double Now,FVector& P,FVector& A,float& Fov) const
    {
        const float T=Global;P=FVector(-1510.,38.*FMath::Sin(T*.22f),365.);A=FVector(95.,0.,315.);Fov=64;
        if(PlatformPreview==TEXT("host")){P=FVector(-732.,-76.+27.*FMath::Sin(.4*T),223.);A=FVector(60.,-52.,186.);Fov=20;}
        if(PlatformPreview==TEXT("prize")){P=FVector(-809.,192.+48.*FMath::Sin(.4*T),301.);A=FVector(-175.,371.,178.);Fov=49;}
        if(PlatformPreview==TEXT("sign")){P=FVector(-487.,-65.+5.*FMath::Fmod(T,15.f),634.);A=FVector(854.,0.,698.);Fov=61;}
        if(PlatformPreview==TEXT("sea")){P=FVector(-212.,-320.+70.*FMath::Sin(.24*T),360.);A=FVector(578.,-312.,360.);Fov=52;}
        if(PlatformPreview==TEXT("crowd")){P=FVector(-640.,40.,278.);A=FVector(40.,-838.,285.);Fov=45;}
        if(PlatformPreview==TEXT("ball")){P=FVector(-666.,-475.,283.);A=FVector(30.,-470.,237.);Fov=45;}
        if(PlatformPreview==TEXT("board")){P=FVector(-561.,238.,310.);A=FVector(644.,312.,295.);Fov=42;}
        if(PlatformPreview==TEXT("game")){P=FVector(-1210.,0.,350.);A=FVector(-337.,0.,244.);Fov=57;}
        // A prepared Grand camera has its own monitor clock. It does not start,
        // pause or advance the confirmed programme move or official result.
        // Unix seconds cannot be represented as float at frame precision.
        // Reduce the double clock first; the camera curve accepts seconds.
        if(!PlatformPreviewMove.IsEmpty())PlatformGrandPoseFor(PlatformPreviewMove,float(FMath::Fmod(Now,double(PlatformMoveDuration(PlatformPreviewMove))/1000.)),P,A,Fov);
        if(PlatformHasPreviewFraming){P+=PlatformPreviewOffset;Fov=PlatformPreviewFov;}
    }
    void TickPlatformPreviewV51(double Now,bool Lost)
    {
        if(!PlatformPreviewCapture||!PlatformPreviewActor.IsValid()||!PlatformPreviewTarget.IsValid()||Lost||Now+.001<PlatformPreviewSampleAt)return;
        PlatformPreviewSampleAt=FMath::Max(PlatformPreviewSampleAt+1./30.,Now);PlatformPreviewCapture->BindAppliedState(PlatformPacket);
        FVector P,A;float Fov;PreviewPoseV51(Now,P,A,Fov);
        PlatformPreviewActor->SetActorLocationAndRotation(P,(A-P).Rotation());
        auto* C=PlatformPreviewActor->GetCaptureComponent2D();C->FOVAngle=Fov;
        C->CaptureScene();++PlatformPreviewSamples;
        FTextureRenderTargetResource* Resource=PlatformPreviewTarget->GameThread_GetRenderTargetResource();
        const auto Sink=PlatformPreviewCapture;
        ENQUEUE_RENDER_COMMAND(VlampieIndependentPreviewReadback)([Resource,Sink](FRHICommandListImmediate&){Sink->ProcessTexture_RenderThread(Resource->GetRenderTargetTexture());});
    }
    FDict PlatformPreviewReceiptV51() const
    {
        FDict R=MakeShared<FJsonObject>();R->SetBoolField(TEXT("available"),PlatformPreviewCapture.IsValid()&&PlatformPreviewActor.IsValid());
        R->SetBoolField(TEXT("independentCamera"),true);R->SetBoolField(TEXT("localAudio"),false);R->SetBoolField(TEXT("programmeConfirmed"),false);
        R->SetStringField(TEXT("camera"),PlatformPreview.IsEmpty()?FString(TEXT("wide")):PlatformPreview);R->SetNumberField(TEXT("width"),640);R->SetNumberField(TEXT("height"),360);
        R->SetNumberField(TEXT("captureRequests"),double(PlatformPreviewSamples));
        if(PlatformPreviewCapture)R->SetStringField(TEXT("captureId"),PlatformPreviewCapture->GetCaptureId());
        R->SetBoolField(TEXT("programmeViewTargetUnchanged"),Player.IsValid()&&Camera.IsValid()&&Player->GetViewTarget()==Camera.Get());
        if(PlatformPreviewActor.IsValid())
        {
            const FVector NativePreviewPosition=PlatformPreviewActor->GetActorLocation();FDict Position=MakeShared<FJsonObject>();
            Position->SetNumberField(TEXT("x"),NativePreviewPosition.X);Position->SetNumberField(TEXT("y"),NativePreviewPosition.Y);Position->SetNumberField(TEXT("z"),NativePreviewPosition.Z);
            R->SetObjectField(TEXT("position"),Position);R->SetNumberField(TEXT("fov"),PlatformPreviewActor->GetCaptureComponent2D()->FOVAngle);
        }
        return R;
    }
    static bool DiagnosticBoolV51(const UObject* Object,const FName Name)
    {const auto* P=FindFProperty<FBoolProperty>(Object->GetClass(),Name);return P&&P->GetPropertyValue_InContainer(Object);}
    void ApplyShadowDiagnosticGroupV51()
    {
        FString Group;if(!FParse::Value(FCommandLine::Get(),TEXT("VlampieV51ShadowDiagnosticGroup="),Group))return;
        if(!FParse::Param(FCommandLine::Get(),TEXT("VlampieV51OfflineDiagnostic"))||FParse::Param(FCommandLine::Get(),TEXT("VlampiePrivateBroadcastV5")))return;
        if(Group!=TEXT("rect-lights")&&Group!=TEXT("spot-lights")&&Group!=TEXT("directional-lights")&&Group!=TEXT("static-studio"))return;
        for(TActorIterator<AActor> It(W);It;++It)
        {
            TInlineComponentArray<ULightComponent*> Emitters;It->GetComponents(Emitters);
            for(auto* L:Emitters){const FString Class=L->GetClass()->GetName();const bool Match=(Group==TEXT("rect-lights")&&Class==TEXT("RectLightComponent"))||(Group==TEXT("spot-lights")&&Class==TEXT("SpotLightComponent"))||(Group==TEXT("directional-lights")&&Class==TEXT("DirectionalLightComponent"));if(Match&&DiagnosticBoolV51(L,TEXT("CastShadows"))){PlatformShadowDiagnosticChanged.Add(L->GetPathName());L->SetCastShadows(false);}}
            if(Group==TEXT("static-studio")){TInlineComponentArray<UStaticMeshComponent*> Meshes;It->GetComponents(Meshes);for(auto* M:Meshes)if(M->CastShadow){PlatformShadowDiagnosticChanged.Add(M->GetPathName());M->SetCastShadow(false);}}
        }
    }
    static double DiagnosticScalarV51(const UObject* Object,const FName Name)
    {const auto* P=FindFProperty<FFloatProperty>(Object->GetClass(),Name);return P?P->GetPropertyValue_InContainer(Object):0.;}
    void WritePlatformInventoryV51(double Now)
    {
        if(!FParse::Param(FCommandLine::Get(),TEXT("VlampieV51Diagnostics"))||Now<PlatformInventoryAt)return;
        PlatformInventoryAt=Now+1.;FDict R=MakeShared<FJsonObject>();TArray<TSharedPtr<FJsonValue>> Primitives,Lights;
        R->SetNumberField(TEXT("version"),1);R->SetNumberField(TEXT("capturedAt"),Now*1000.);R->SetStringField(TEXT("nativeBuildSha256"),PlatformNativeBuildHash);
        for(TActorIterator<AActor> It(W);It;++It)
        {
            TInlineComponentArray<UPrimitiveComponent*> Parts;It->GetComponents(Parts);
            for(const auto* P:Parts){if(!P->IsRegistered())continue;FDict D=MakeShared<FJsonObject>();D->SetStringField(TEXT("path"),P->GetPathName());D->SetStringField(TEXT("class"),P->GetClass()->GetName());D->SetBoolField(TEXT("visible"),P->IsVisible());D->SetBoolField(TEXT("castShadow"),P->CastShadow);D->SetBoolField(TEXT("castDynamicShadow"),P->bCastDynamicShadow);D->SetStringField(TEXT("boundsOrigin"),P->Bounds.Origin.ToString());D->SetStringField(TEXT("boundsExtent"),P->Bounds.BoxExtent.ToString());D->SetNumberField(TEXT("boundsSphereRadiusCm"),P->Bounds.SphereRadius);if(const auto* M=Cast<UStaticMeshComponent>(P)){if(const UStaticMesh* Mesh=M->GetStaticMesh().Get()){D->SetStringField(TEXT("meshAsset"),Mesh->GetPathName());D->SetBoolField(TEXT("hasValidNaniteData"),Mesh->HasValidNaniteData());}}D->SetStringField(TEXT("mobility"),P->Mobility==EComponentMobility::Movable?TEXT("movable"):TEXT("static-or-stationary"));Primitives.Add(MakeShared<FJsonValueObject>(D));}
            TInlineComponentArray<ULightComponent*> Emitters;It->GetComponents(Emitters);
            for(const auto* L:Emitters){if(!L->IsRegistered())continue;FDict D=MakeShared<FJsonObject>();D->SetStringField(TEXT("path"),L->GetPathName());D->SetStringField(TEXT("class"),L->GetClass()->GetName());D->SetBoolField(TEXT("visible"),L->IsVisible());D->SetBoolField(TEXT("castShadows"),DiagnosticBoolV51(L,TEXT("CastShadows")));D->SetBoolField(TEXT("castVolumetricShadow"),DiagnosticBoolV51(L,TEXT("bCastVolumetricShadow")));D->SetNumberField(TEXT("intensity"),L->Intensity);for(const TCHAR* Field:{TEXT("AttenuationRadius"),TEXT("OuterConeAngle"),TEXT("InnerConeAngle"),TEXT("ContactShadowLength")})D->SetNumberField(Field,DiagnosticScalarV51(L,Field));D->SetStringField(TEXT("position"),L->GetComponentLocation().ToString());Lights.Add(MakeShared<FJsonValueObject>(D));}
        }
        R->SetArrayField(TEXT("primitives"),Primitives);R->SetArrayField(TEXT("lights"),Lights);R->SetBoolField(TEXT("readOnlyInventory"),true);R->SetNumberField(TEXT("offlineDiagnosticChangedComponents"),PlatformShadowDiagnosticChanged.Num());R->SetBoolField(TEXT("localAudio"),false);
        FString Raw;FJsonSerializer::Serialize(R,TJsonWriterFactory<>::Create(&Raw));if(!IFileManager::Get().FileExists(*(PlatformDirectory/TEXT("diagnostics-v51-original.json"))))FFileHelper::SaveStringToFile(Raw,*(PlatformDirectory/TEXT("diagnostics-v51-original.json")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
        const auto Temp=PlatformDirectory/TEXT("diagnostics-v51.json.tmp");if(FFileHelper::SaveStringToFile(Raw,*Temp,FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))IFileManager::Get().Move(*(PlatformDirectory/TEXT("diagnostics-v51.json")),*Temp,true);
        ApplyShadowDiagnosticGroupV51();
    }
