    // Narrow V22 presentation controls. These cannot draw, choose a winner or play audio.
    FString PlatformLightMode=TEXT("auto"),PlatformLightPreset,PlatformLook=TEXT("camera"),PlatformCaption,PlatformExpression=TEXT("warm");
    FString PlatformAction,PlatformEffect,PlatformManualScene,PlatformSceneKey;
    float PlatformMaster=1.f;bool PlatformSignVisible=true,PlatformPrizeVisible=true,PlatformSceneRecovered=true,PlatformRecoverPending=false;
    double PlatformActionAt=-100,PlatformEffectAt=-100,PlatformSceneAt=0,PlatformManualAt=-100,PlatformPulseAt=-100;
    // World-space offsets in centimetres; preparing never writes the programme camera.
    bool PlatformHasFraming=false,PlatformHasPreviewFraming=false;
    FVector PlatformFramingOffset=FVector::ZeroVector,PlatformPreviewOffset=FVector::ZeroVector;
    float PlatformFramingFov=64.f,PlatformPreviewFov=64.f;
    bool ReadPlatformFraming(const FDict& Object,const TCHAR* Field,bool& Present,FVector& Offset,float& Fov) const
    {
        Present=Object->HasField(Field);Offset=FVector::ZeroVector;Fov=64.f;if(!Present)return true;
        const FDict *Framing=nullptr,*Shift=nullptr;double X=0,Y=0,Z=0,Angle=0;
        if(!Object->TryGetObjectField(Field,Framing)||!Framing||!Framing->IsValid()||(*Framing)->Values.Num()!=2||
          !(*Framing)->TryGetObjectField(TEXT("offset"),Shift)||!Shift||!Shift->IsValid()||(*Shift)->Values.Num()!=3||
          !(*Shift)->TryGetNumberField(TEXT("x"),X)||!(*Shift)->TryGetNumberField(TEXT("y"),Y)||!(*Shift)->TryGetNumberField(TEXT("z"),Z)||
          !(*Framing)->TryGetNumberField(TEXT("fov"),Angle)||!FMath::IsFinite(X)||!FMath::IsFinite(Y)||!FMath::IsFinite(Z)||!FMath::IsFinite(Angle)||
          FMath::Abs(X)>150||FMath::Abs(Y)>150||FMath::Abs(Z)>150||Angle<15||Angle>100)return false;
        Offset=FVector(X,Y,Z);Fov=float(Angle);return true;
    }
    void ResetPlatformControlsV5()
    {PlatformHasFraming=PlatformHasPreviewFraming=false;PlatformFramingOffset=PlatformPreviewOffset=FVector::ZeroVector;PlatformLightMode=TEXT("auto");PlatformLightPreset.Empty();PlatformLook=TEXT("camera");PlatformCaption.Empty();PlatformExpression=TEXT("warm");PlatformMaster=1.f;PlatformSignVisible=PlatformPrizeVisible=true;PlatformAction.Empty();PlatformEffect.Empty();PlatformManualScene.Empty();PlatformPulseAt=-100;}
    bool PlatformOneOf(const FString& Value,std::initializer_list<const TCHAR*> Values) const
    {for(const auto* V:Values)if(Value==V)return true;return false;}
    bool PlatformLight(const FString& V) const
    {return PlatformOneOf(V,{TEXT("idle"),TEXT("opening"),TEXT("ball"),TEXT("control"),TEXT("caller"),TEXT("intro"),TEXT("hold"),TEXT("finale"),TEXT("wait"),TEXT("sign-auto"),TEXT("sign-steady"),TEXT("sign-chase"),TEXT("sign-blink"),TEXT("sign-off")});}
    FString PlatformCueKind(const FString& Cue) const
    {
        if(Cue==TEXT("opening"))return TEXT("opening");
        if(Cue==TEXT("rules")||Cue==TEXT("round-change"))return TEXT("intro");
        if(Cue==TEXT("pause"))return TEXT("hold");if(Cue==TEXT("call"))return TEXT("caller");
        if(Cue==TEXT("finale"))return TEXT("finale");if(Cue==TEXT("end"))return TEXT("wait");return TEXT("");
    }
    bool ValidatePlatformControl(const FString& Type,const FDict& P) const
    {
        FString Value,Actor;double Number=0;bool Visible=false;
        if(Type==TEXT("light.preset"))return P->TryGetStringField(TEXT("preset"),Value)&&PlatformLight(Value);
        if(Type==TEXT("light.mode"))return P->TryGetStringField(TEXT("mode"),Value)&&(Value==TEXT("auto")||Value==TEXT("manual"));
        if(Type==TEXT("light.intensity"))return P->TryGetNumberField(TEXT("value"),Number)&&FMath::IsFinite(Number)&&Number>=0&&Number<=1;
        if(Type==TEXT("light.pulse"))return P->Values.IsEmpty();
        if(Type==TEXT("effect.play"))return P->TryGetStringField(TEXT("effect"),Value)&&(Value==TEXT("sparks")||Value==TEXT("confetti"));
        if(Type==TEXT("scene.cue"))return P->TryGetStringField(TEXT("cue"),Value)&&!PlatformCueKind(Value).IsEmpty();
        if(Type==TEXT("decor.visibility"))return P->TryGetStringField(TEXT("target"),Value)&&(Value==TEXT("sign")||Value==TEXT("prize-display"))&&P->TryGetBoolField(TEXT("visible"),Visible);
        if(!P->TryGetStringField(TEXT("actor"),Actor)||Actor!=TEXT("vlampie"))return false;
        if(Type==TEXT("actor.stop"))return true;
        if(Type==TEXT("actor.caption"))return P->TryGetStringField(TEXT("text"),Value)&&Value.Len()<=500&&!Value.Contains(TEXT("\n"))&&!Value.Contains(TEXT("\r"));
        if(Type==TEXT("actor.expression"))return P->TryGetStringField(TEXT("expression"),Value)&&PlatformOneOf(Value,{TEXT("warm"),TEXT("proud"),TEXT("excited"),TEXT("calm")});
        if(Type==TEXT("actor.look"))return P->TryGetStringField(TEXT("target"),Value)&&PlatformOneOf(Value,{TEXT("camera"),TEXT("machine"),TEXT("desk"),TEXT("audience")});
        return Type==TEXT("actor.action")&&P->TryGetStringField(TEXT("action"),Value)&&PlatformOneOf(Value,{TEXT("rest"),TEXT("wave"),TEXT("offer"),TEXT("listen"),TEXT("nod"),TEXT("applause"),TEXT("stand")});
    }
    bool ReadPlatformRig(const FDict& Snapshot,bool Apply)
    {
        const FDict *Rig=nullptr,*Light=nullptr,*Actor=nullptr,*Decor=nullptr;
        if(!Snapshot->TryGetObjectField(TEXT("rig"),Rig))return true; // old checkpoint packets remain readable
        FString Mode,Preset,Look,Caption,Expression;double RigGain=0;bool SignVisible=false,PrizeVisible=false;
        if(!Rig||!Rig->IsValid()||!(*Rig)->TryGetObjectField(TEXT("light"),Light)||!Light||!Light->IsValid()||
          !(*Rig)->TryGetObjectField(TEXT("actor"),Actor)||!Actor||!Actor->IsValid()||!(*Rig)->TryGetObjectField(TEXT("decor"),Decor)||!Decor||!Decor->IsValid()||
          !(*Light)->TryGetStringField(TEXT("mode"),Mode)||(Mode!=TEXT("auto")&&Mode!=TEXT("manual"))||
          !(*Light)->TryGetNumberField(TEXT("intensity"),RigGain)||!FMath::IsFinite(RigGain)||RigGain<0||RigGain>1||
          !(*Actor)->TryGetStringField(TEXT("look"),Look)||!PlatformOneOf(Look,{TEXT("camera"),TEXT("machine"),TEXT("desk"),TEXT("audience")})||
          !(*Actor)->TryGetStringField(TEXT("expression"),Expression)||!PlatformOneOf(Expression,{TEXT("warm"),TEXT("proud"),TEXT("excited"),TEXT("calm")})||
          !(*Actor)->TryGetStringField(TEXT("caption"),Caption)||Caption.Len()>500||
          !(*Decor)->TryGetBoolField(TEXT("sign"),SignVisible)||!(*Decor)->TryGetBoolField(TEXT("prize-display"),PrizeVisible))return false;
        if((*Light)->TryGetStringField(TEXT("preset"),Preset)&&!PlatformLight(Preset))return false;
        const FDict *Released=nullptr,*Result=nullptr,*ReleasedWinner=nullptr;FString ReleasedId,ResultId,ReleasedName,WinnerName;bool Acknowledged=false;
        if((*Rig)->TryGetObjectField(TEXT("officialResult"),Released))
        {
            if(!Released||!Released->IsValid()||!(*Released)->TryGetStringField(TEXT("id"),ReleasedId)||!(*Released)->TryGetStringField(TEXT("winner"),ReleasedName)||
              !Snapshot->TryGetObjectField(TEXT("result"),Result)||!Result||!Result->IsValid()||!(*Result)->TryGetBoolField(TEXT("acknowledged"),Acknowledged)||!Acknowledged||
              !(*Result)->TryGetStringField(TEXT("id"),ResultId)||ResultId!=ReleasedId||!(*Result)->TryGetObjectField(TEXT("winner"),ReleasedWinner)||!ReleasedWinner||!ReleasedWinner->IsValid()||
              !(*ReleasedWinner)->TryGetStringField(TEXT("name"),WinnerName)||WinnerName!=ReleasedName)return false;
        }
        if(Apply){PlatformLightMode=Mode;PlatformLightPreset=Preset;PlatformMaster=float(RigGain);PlatformLook=Look;PlatformExpression=Expression;PlatformCaption=Caption;PlatformSignVisible=SignVisible;PlatformPrizeVisible=PrizeVisible;}
        return true;
    }
    bool ApplyPlatformControl(const FString& Type,const FDict& P,double Now)
    {
        if(!ValidatePlatformControl(Type,P))return false;
        if(!PlatformHold.IsEmpty()&&(Type==TEXT("effect.play")||Type==TEXT("actor.action")||Type==TEXT("light.pulse")||(Type==TEXT("scene.cue")&&P->GetStringField(TEXT("cue"))!=TEXT("pause"))))return false;
        if(Type==TEXT("light.preset"))PlatformLightPreset=P->GetStringField(TEXT("preset"));
        else if(Type==TEXT("light.mode")){PlatformLightMode=P->GetStringField(TEXT("mode"));if(PlatformLightMode==TEXT("auto"))PlatformLightPreset.Empty();}
        else if(Type==TEXT("light.intensity"))PlatformMaster=float(P->GetNumberField(TEXT("value")));
        else if(Type==TEXT("light.pulse"))PlatformPulseAt=Now;
        else if(Type==TEXT("actor.action")){PlatformAction=P->GetStringField(TEXT("action"));PlatformActionAt=Now;}
        else if(Type==TEXT("actor.expression"))PlatformExpression=P->GetStringField(TEXT("expression"));
        else if(Type==TEXT("actor.look"))PlatformLook=P->GetStringField(TEXT("target"));
        else if(Type==TEXT("actor.caption"))PlatformCaption=P->GetStringField(TEXT("text"));
        else if(Type==TEXT("actor.stop")){PlatformAction.Empty();PlatformEffect.Empty();PlatformCaption.Empty();PlatformLook=TEXT("camera");PlatformManualScene.Empty();}
        else if(Type==TEXT("effect.play")){PlatformEffect=P->GetStringField(TEXT("effect"));PlatformEffectAt=Now;}
        else if(Type==TEXT("scene.cue")){PlatformManualScene=PlatformCueKind(P->GetStringField(TEXT("cue")));PlatformManualAt=Now;}
        else if(Type==TEXT("decor.visibility")){if(P->GetStringField(TEXT("target"))==TEXT("sign"))PlatformSignVisible=P->GetBoolField(TEXT("visible"));else PlatformPrizeVisible=P->GetBoolField(TEXT("visible"));}
        return true;
    }
    FString PlatformCanonicalKind(bool Held,bool Spin) const
    {
        if(PlatformScene==TEXT("call"))return TEXT("caller");
        if(PlatformScene==TEXT("checking"))return TEXT("control");
        if(Held)return TEXT("hold");if(Spin||Time13()-PlatformRevealAt<3.f)return TEXT("ball");
        if(PlatformScene==TEXT("winner"))return TEXT("bingo");
        if(PlatformScene==TEXT("end"))return TEXT("wait");
        const FDict *Rig=nullptr,*Cue=nullptr;FString Type,Presented;
        if(PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("rig"),Rig)&&Rig&&Rig->IsValid()&&(*Rig)->TryGetStringField(TEXT("scene"),Presented)&&PlatformOneOf(Presented,{TEXT("opening"),TEXT("intro"),TEXT("prize"),TEXT("gallery"),TEXT("beach"),TEXT("caller"),TEXT("finale"),TEXT("wait"),TEXT("bingo")}))return Presented;
        if(PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("rig"),Rig)&&Rig&&Rig->IsValid()&&(*Rig)->TryGetObjectField(TEXT("cue"),Cue)&&Cue&&Cue->IsValid())(*Cue)->TryGetStringField(TEXT("type"),Type);
        if(Type==TEXT("intro"))return TEXT("intro");return PlatformCueKind(Type).IsEmpty()?FString(TEXT("idle")):PlatformCueKind(Type);
    }
    void PlatformVisualsV5(double Now,bool Held,bool Lost,bool Spin,float DrawT,float Open)
    {
        if(Held){PlatformAction.Empty();PlatformEffect.Empty();PlatformManualScene.Empty();PlatformPulseAt=-100;}
        const FString Canonical=PlatformCanonicalKind(Held,Spin);
        FString CueId;const FDict *RigKey=nullptr,*CueKey=nullptr;if(PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("rig"),RigKey)&&RigKey&&RigKey->IsValid()&&(*RigKey)->TryGetObjectField(TEXT("cue"),CueKey)&&CueKey&&CueKey->IsValid())(*CueKey)->TryGetStringField(TEXT("id"),CueId);
        const FString RenderKey=PlatformEpoch+TEXT(":")+Canonical+TEXT(":")+CueId;
        if(RenderKey!=PlatformSceneKey){PlatformSceneKey=RenderKey;PlatformSceneAt=PlatformRecoverPending?Now-30.:Now;PlatformSceneRecovered=PlatformRecoverPending||Lost;PlatformRecoverPending=false;if(Now-PlatformManualAt>.1)PlatformManualScene.Empty();}
        FString Scene=!Held&&!PlatformManualScene.IsEmpty()&&Now-PlatformManualAt<30?PlatformManualScene:Canonical;
        const bool ManualScene=Scene==PlatformManualScene&&!PlatformManualScene.IsEmpty();
        const float Time=ManualScene?float(Now-PlatformManualAt):Scene==TEXT("ball")?DrawT:PlatformSceneRecovered?30.f:float(Now-PlatformSceneAt);
        const float Span=30.f;
        FDict Meta=MakeShared<FJsonObject>();TArray<TSharedPtr<FJsonValue>> Rows;
        for(float At:{Time,Time+.02f}){TArray<TSharedPtr<FJsonValue>> Row;for(float V:{At,Open,0.f,0.f,0.f,0.f})Row.Add(MakeShared<FJsonValueNumber>(V));Rows.Add(MakeShared<FJsonValueArray>(Row));}
        Meta->SetArrayField(TEXT("visemes"),Rows);
        const float Look=PlatformLook==TEXT("machine")?-1.f:PlatformLook==TEXT("desk")?.55f:PlatformLook==TEXT("audience")?-.55f:0.f;
        Host.Cue(Scene,Time,Span,Meta,Look);
        V22Acting::Response Manual;const float A=float(Now-PlatformActionAt),Gain=Held?0.f:V22Acting::Window(A,0.f,PlatformAction==TEXT("listen")?8.f:3.f,.35f);
        if(PlatformAction==TEXT("wave"))Manual.Wave=Gain;
        if(PlatformAction==TEXT("offer"))Manual.Offer=Gain;
        if(PlatformAction==TEXT("listen"))Manual.Listen=Gain;
        if(PlatformAction==TEXT("nod"))Manual.Nod=Gain*(.5f+.5f*FMath::Sin(A*6.f));
        if(PlatformAction==TEXT("applause"))Manual.Applause=Gain;
        if(PlatformAction==TEXT("stand"))Manual.Stand=Gain;
        Manual.Smile=PlatformExpression==TEXT("excited")?.9f:PlatformExpression==TEXT("proud")?.7f:PlatformExpression==TEXT("calm")?.35f:.55f;
        Manual.Brow=PlatformExpression==TEXT("excited")?.45f:PlatformExpression==TEXT("proud")?.25f:.05f;
        Host.Pose(Global,0,0,Open,0,false,0,&Manual,true);Board.Tick(Global,0);
        FDict DecorCue=MakeShared<FJsonObject>();FString ReleasedWinner;
        const FDict *Rig=nullptr,*Official=nullptr,*PrizeMeta=nullptr;
        if(PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("rig"),Rig)&&Rig&&Rig->IsValid()&&(*Rig)->TryGetObjectField(TEXT("prize"),PrizeMeta)&&PrizeMeta&&PrizeMeta->IsValid())DecorCue->SetObjectField(TEXT("prize"),*PrizeMeta);
        if(PlatformSnapshot&&PlatformSnapshot->TryGetObjectField(TEXT("rig"),Rig)&&Rig&&Rig->IsValid()&&(*Rig)->TryGetObjectField(TEXT("officialResult"),Official)&&Official&&Official->IsValid())
        {FString Prize;(*Official)->TryGetStringField(TEXT("winner"),ReleasedWinner);(*Official)->TryGetStringField(TEXT("prize"),Prize);FDict Product=MakeShared<FJsonObject>();Product->SetStringField(TEXT("title"),Prize);if(!DecorCue->HasField(TEXT("prize")))DecorCue->SetObjectField(TEXT("prize"),Product);}
        // Generic projection has no private caller identity. Never substitute a previous winner for a caller.
        Board.Show22(PlatformPrizeVisible&&Scene!=TEXT("caller")&&!(Scene==TEXT("gallery")&&ReleasedWinner.IsEmpty())?Scene:TEXT(""),Time,Span,DecorCue,ReleasedWinner,Lost);
        FString LightKind=PlatformLightPreset.IsEmpty()?Scene:PlatformLightPreset;
        const FString SignMode=LightKind.StartsWith(TEXT("sign-"))?LightKind.Mid(5):TEXT("auto");
        if(LightKind.StartsWith(TEXT("sign-")))LightKind=Scene;
        const float Pulse=Held?1.f:1.f-.18f*FMath::Square(FMath::Sin(PI*FMath::Clamp(float(Now-PlatformPulseAt),0.f,1.f)));
        const bool CallStars=PlatformCallStarsV51(Now,Lost);
        const float EffectTime=CallStars?float(Now-PlatformCallMagicStartedAt):Held?-1.f:float(Now-PlatformEffectAt);
        Sign.SetMode(Held?TEXT("steady"):SignMode,Global);Sign.PlatformVisible(PlatformSignVisible);
        Licht.Tick(Global,LightKind,true,Time,Span,0,Balls.Num(),Sign,Held,false,false,PlatformMaster*Pulse,EffectTime<5.f?(CallStars?FString(TEXT("sparks")):PlatformEffect):FString(),EffectTime);
        if(CallStars)Licht.TickPlatformCallStarsV51(EffectTime);
        TickPlatformCallBubblesV51(Now,Lost);
        Sign.Tick(Global,LightKind,true,Time,Span,0);
    }
