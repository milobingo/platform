#pragma once
// Shared, absolute-time score. Pure C++ so every frame, pause, replay and
// deadline can be exercised without opening the editor or using a wall clock.
#include "VLicht.h"
namespace V22Score
{
enum class Scene { Idle, Ball, Check, Rejected, Game, Win, Open, Coast, Prize, Talk, Gallery, Intro, Hold, Finale, Wait };
constexpr float Tau=6.28318530718f;
inline float Ramp(float T,float A,float B){return V14Bulbs::Ease((T-A)/(B-A));}
inline float Window(float T,float Start,float Rise,float Release,float End)
{
    return Ramp(T,Start,Rise)*(1.f-Ramp(T,Release,End));
}
struct Point {float X,Y,Z;};
// In cm. Same coordinate change, pedestal offset, smoothstep and arced
// flight as podium.js and export.cjs. Only sampled up to the public reveal.
inline Point Ball(float T)
{
    const float F=Ramp(T,.5f,3.5f);
    return {-123.f-299.f*F,-470.f*(1.f-F),259.f+69.f*std::sin(Tau*.5f*F)+9.5f*(1.f-F)};
}
struct State
{
    float K=0.f, Time=0.f, House=1.f, Gold=1.f, Stars=.44f, Fog=1.f;
    float Move=.15f, Beam=.36f, Violet=0.f, Amber=.16f, Crowds=.93f;
    float Focus=0.f, Drum=0.f, Medal=0.f, Price=0.f, Trail=0.f;
    float Chase=0.f, Party=0.f, Sparks=-1.f, Confetti=-1.f, Arch=0.f;
    float Rim=0.f, Sign=1.f, ArchPosition=0.f;
    int Variant=0;
};
inline State Sample(Scene S,float Clock,float T,float Duration,int Number,bool Calm,bool Repeat,bool FinalGame)
{
    State L;
    L.Time=T;
    // Keep idle optics quiet. Continuous scene animation is restarted from
    // scene-local time for deterministic recovery, independent of civil time.
    L.K=S==Scene::Idle?Clock:T;
    L.Variant=Number>0?Number%3:0;
    L.Rim=3.5f+2.6f*std::sin(.23f*L.K);
    const bool Waiting=S==Scene::Check || S==Scene::Hold || S==Scene::Wait;
    if(Waiting || Calm)
    {
        L.K=0.f;L.Rim=3.5f;L.Stars=.41f;L.Move=0.f;L.Beam=.15f;
        L.Amber=.48f;L.Crowds=.84f;L.Fog=.86f;
        L.Price=(S==Scene::Prize)?.75f:0.f;
        L.Focus=(S==Scene::Check)?.7f:0.f;
        return L;
    }
    float Celebration=-100.f;
    if(S==Scene::Open)
    {
        L.House=.58f+.42f*Ramp(T,4.f,13.f);
        L.Gold=.67f+.33f*Ramp(T,4.f,9.f);
        L.Stars=.31f+.13f*Ramp(T,9.f,11.f)+.56f*Window(T,4.f,8.f,16.f,19.f);
        L.Sign=.60f+.40f*Ramp(T,5.f,12.f)+.11f*Window(T,12.f,14.f,16.f,18.f);
        L.Chase=Window(T,8.f,10.f,14.f,16.f);
        L.Crowds=.49f+.44f*Ramp(T,7.f,13.f)+.21f*Window(T,9.f,11.f,13.f,15.f);
        L.Arch=Window(T,4.f,4.4f,9.f,10.f);
        L.ArchPosition=(9.f-T)/5.f;
        L.Beam=.16f+.20f*Ramp(T,4.f,8.f)+.60f*Window(T,6.f,10.f,12.f,17.f);
        L.Move+=.68f*Window(T,4.f,9.f,12.f,18.f);
        L.Fog+=.10f*Window(T,7.f,9.f,12.f,17.f);
    }
    if(S==Scene::Ball)
    {
        L.Drum=Window(T,0.f,.65f,1.52f,3.36f);
        L.Medal=Window(T,3.5f,4.55f,5.25f,6.f);
        L.Trail=Window(T,.50f,.85f,3.f,3.5f);
        if(T<=6.f) L.Rim=10.f+T;  // V9 etched floor sections, CPD echo begins at 10.5
        L.Beam+=.31f*L.Drum+.18f*L.Medal;
        L.Move+=.33f*L.Drum;
        L.Gold+=.12f*L.Medal;
        L.Amber+=.68f*L.Medal;
        L.Chase=Window(T,3.5f,3.78f,5.37f,6.f);
    }
    if(S==Scene::Rejected)
    {
        L.Beam=.15f+.21f*Ramp(T,0.f,4.4f);
        L.Move*=Ramp(T,1.f,4.f);L.Amber+=.27f*(1.f-Ramp(T,0.f,4.f));
    }
    if(S==Scene::Talk || S==Scene::Coast || S==Scene::Gallery)
    {
        L.Beam=.21f;L.Move=.08f;L.Fog=.83f;L.Amber=.37f;
        L.Focus=S==Scene::Talk?.72f:.3f;
    }
    if(S==Scene::Prize)
    {
        L.Price=Window(T,0.f,2.f,9.f,12.f);
        L.Amber+=.55f*L.Price;
        L.Sign+=.05f*L.Price;
    }
    if(S==Scene::Intro)
    {
        const float Deep=Window(T,0.f,5.f,19.f,28.f);
        L.House-=.28f*Deep;L.Crowds-=.28f*Deep;
        L.Stars+=.54f*Window(T,6.f,11.f,27.f,36.f);
        L.Price=Window(T,23.f,26.f,33.f,40.f);
        L.Arch=Window(T,7.f,8.f,14.f,16.f);
        L.ArchPosition=(T-7.f)/7.f;
        L.Move+=.56f*Window(T,6.f,11.f,22.f,26.f);
        L.Beam+=.36f*Window(T,6.f,11.f,22.f,26.f);
        L.Chase=Window(T,7.f,10.f,16.f,19.f);
        L.Amber+=.58f*L.Price;
        L.Gold+=.2f*L.Price-.13f*Deep;
    }
    if(S==Scene::Game)
    {
        const float Post=T-10.f-Duration;
        const float Duel=Window(T,0.f,4.3f,9.f+Duration,10.f+Duration);
        const float Rise=Window(T,2.f,6.f,8.f,11.f);
        L.Beam+=.31f*Rise+.10f*Duel;
        L.Move+=.64f*Rise+.19f*Duel;
        L.Violet=.72f*Duel;
        L.Crowds-=.16f*Duel;
        L.Stars+=.19f*Duel;
        L.Fog+=.09f*Rise;
        if(!FinalGame) Celebration=Post;
    }
    if(S==Scene::Win) Celebration=T-1.f;
    if(S==Scene::Finale)
    {
        L.Price=Window(T,2.4f,3.2f,7.f,8.5f);
        L.Amber+=.47f*L.Price;
        L.Sign+=.10f*Window(T,11.f,12.4f,14.f,15.f);
        Celebration=T-8.f;
    }
    if(!Repeat && Celebration>=0.f && Celebration<6.2f)
    {
        const float Q=Window(Celebration,0.f,.38f,3.8f,6.2f);
        L.Party=Q;
        L.House+=.14f*Q;L.Crowds+=.32f*Q;L.Gold+=.24f*Q;
        L.Beam+=.63f*Q;L.Move+=.8f*Q;L.Stars+=.52f*Q;
        L.Amber+=.73f*Q;L.Fog+=.10f*Q;
        L.Rim=40.f+Celebration;
        L.Sparks=Celebration;
        // The game exporter already supplies confetti for regular wins.
        if(S==Scene::Finale) L.Confetti=Celebration;
    }
    return L;
}
inline float Bulb(const State& L,int Zone)
{
    const float Phase=Tau*(1.15f*L.Time-.125f*Zone);
    const float Sweep=.5f+.5f*std::cos(Phase);
    const float Fest=.5f+.5f*std::cos(Tau*(L.Time+.5f*(Zone&1)));
    return 5.f+L.Chase*(-3.9f+6.8f*Sweep*Sweep)+L.Party*(-3.95f+6.6f*Fest);
}
}
