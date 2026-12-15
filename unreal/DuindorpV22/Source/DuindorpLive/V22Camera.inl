        if(V22)
        {
            auto Wide=[&](){P=FVector(-1510.,38.*FMath::Sin(Global*.22f),365.);A=FVector(95.,0.,315.);Fov=64.f;};
            auto CloseHost=[&](){P=FVector(-732.,-76.+27.*FMath::Sin(.4*T),223.);A=FVector(60.,-52.,186.);Fov=20;};
            auto ClosePrize=[&](){P=FVector(-809.,192.+48.*FMath::Sin(.4*T),301.);A=FVector(-175.,371.,178.);Fov=49;};
            auto SignShot=[&](){P=FVector(-487.,-65.+5.*T,634.); A=FVector(854.,0.,698.);Fov=61;};
            auto Sea=[&](){P=FVector(-212.,-320.+70.*FMath::Sin(.24*T),360.);A=FVector(578.,-312.,360.);Fov=52;};
            auto Crowd=[&](){P=FVector(-640.,40.,278.);A=FVector(40.,-838.,285.);Fov=45;};
            auto Drum=[&](){P=FVector(-666.,-475.,283.);A=FVector(30.,-470.,237.);Fov=45;};
            if(bPlaying)
            {
                if(Kind==TEXT("opening"))
                {
                    if(T<4)Sea();
                    else if(T<9){P=FVector(-1288.,-210.+47.*(T-4),314.+36.*(T-4));A=FVector(712.,-165.,500.);Fov=46;}
                    else if(T<14){Wide();P.Y=-300.+60.*(T-9);P.Z+=45.*(14-T);}
                    else if(T<19){SignShot();Fov=66-6*Ease13((T-14)/3.8f);}
                    else if(T<26)CloseHost();
                    else {Wide();P.Y=-110.; Fov=57;}
                }
                else if(Kind==TEXT("intro"))
                {
                    Wide();
                    if(T>=7&&T<15) {P.Z=381.+22.*(T-7);A.Z=522.;}
                    if(T>=15&&T<24)Sea();
                    if(T>=24&&T<34)ClosePrize();
                    if(T>=41)CloseHost();
                }
                else if(Kind==TEXT("finale"))
                {
                    Wide();
                    if(T>=3&&T<8)ClosePrize();
                    if(T>=8&&T<9.5f)Crowd();
                    if(T>=12)SignShot();
                }
                else if(Kind==TEXT("beach")) {if(T>=5&&T<24&&!bOutage)Sea();else Wide();}
                else if(Kind==TEXT("gallery"))Sea();
                else if(Kind==TEXT("speechtest"))CloseHost();
                else if(Kind==TEXT("prize") || Kind==TEXT("caller"))
                { if(Kind==TEXT("prize")&&T>2&&T<10)ClosePrize();else Wide(); }
                else if(Kind==TEXT("wait")||Kind==TEXT("hold")) Wide();
                if(Game && Post>=3.3f && Post<4.8f && !bLiveFinal)Crowd();
                if(Game && Kind==TEXT("pusher") && U>Duration*.86&&Post<.5f) {P=FVector(-1180.,-13.,553.);A=FVector(-337.,0.,232.);Fov=56;}
                if(Game && Kind==TEXT("midnight") && U>Duration*.75&&Post<.3f) {P=FVector(-1090.,0.,291.);A=FVector(-337.,0.,246.);Fov=55;}
            }
            if(Camera22==TEXT("sea"))Sea();
            if(Camera22==TEXT("sign"))SignShot();
            if(Camera22==TEXT("wide"))Wide();
            if(Camera22==TEXT("host"))CloseHost();
            if(Camera22==TEXT("prize"))ClosePrize();
            if(Camera22==TEXT("crowd"))Crowd();
            if(Camera22==TEXT("ball"))Drum();
            if(Camera22==TEXT("board")){P=FVector(-561.,238.,310.);A=FVector(644.,312.,295.);Fov=42;}
            if(Camera22==TEXT("game")){P=FVector(-1210.,0.,Kind==TEXT("pusher")?505.:350.);A=FVector(-337.,0.,244.);Fov=57;}
        }
        // Integrated camera framing only affects the confirmed native programme camera.
        // Preview is metadata until TAKE; this build has no separate preview render target.
        if(bPlatformV5)PlatformGrandPose(PlatformMoveTime(Time13()),P,A,Fov);
        if(bPlatformV5&&PlatformHasFraming){P+=PlatformFramingOffset;Fov=PlatformFramingFov;}
