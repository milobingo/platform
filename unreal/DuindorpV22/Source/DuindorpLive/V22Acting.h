#pragma once
#include <cmath>

// Pure animation curves. Seconds are relative to the cue, not the wall clock.
// This header deliberately has no dependency on Unreal, so the same motion
// limits can be exercised by the portable rehearsal checks.
namespace V22Acting
{
enum class Scene { Idle, Opening, Ball, Review, Rejected, Bingo, Beach, Prize, Guest,
                   Gallery, Intro, Hold, Finale, Wait, Game };
struct Mouth
{
    float Open=0, Round=0, Wide=0, Seal=0, Teeth=0;
};
struct Response
{
    float Eyes=0, Head=0, Body=0, Pitch=0, Wave=0, Offer=0, Listen=0, Nod=0;
    float Smile=0, Jaw=0, Brow=0;
    float Applause=0, Stand=0, Focus=0;
};
inline float Sat(float x) {return x<0.f ? 0.f : x>1.f ? 1.f : x;}
inline float Ease(float x) {x=Sat(x);return x*x*(3.f-2.f*x);}
inline float Window(float t,float a,float b,float fade)
{
    return Ease((t-a)/fade)*Ease((b-t)/fade);
}
inline float Bump(float t,float mid,float width)
{
    const float k=(t-mid)/width;
    return k*k>12.f?0.f:std::exp(-k*k);
}
inline Response Sample(Scene kind,float t,float length,float cam,const Mouth& m,float party)
{
    Response r;
    // Eyes lead, then head, then torso. Curve evaluation has no history, so a
    // cut back into the middle of an utterance exactly reproduces the pose.
    float from=0.f,to=0.f,side=0.f,up=0.f;
    float warmth=.45f;
    if(kind==Scene::Opening)
    {
        r.Wave=Window(t,18.75f,22.64f,.68f);
        r.Nod=Bump(t,20.23f,.27f)+.6f*Bump(t,24.5f,.39f);
        r.Applause=.85f*Window(t,9.f,16.3f,1.42f)+.69f*Window(t,18.8f,23.5f,1.f);
        warmth+=.32f*Window(t,18.5f,28.f,1.f);
        from=26.1f;to=29.92f;side=-.84f;up=-.17f;
    }
    else if(kind==Scene::Ball)
    {
        from=.02f;to=3.62f;side=-1.f;up=.16f;
        r.Nod=.62f*Bump(t,3.8f,.2f);
        r.Offer=.42f*Window(t,3.46f,5.61f,.48f);
        // Follow the moving ball from the left towards the lens.
        side*=1.f-.93f*Ease((t-.53f)/2.93f);
    }
    else if(kind==Scene::Beach)
    {
        from=2.28f;to=24.17f;side=-1.f;up=.65f;
        r.Offer=.43f*Window(t,3.1f,6.f,.6f);
        r.Listen=.8f*Window(t,6.f,22.f,.95f);
        r.Nod=.88f*Bump(t,11.f,.29f)+.6f*Bump(t,17.74f,.35f);
    }
    else if(kind==Scene::Guest)
    {
        from=2.78f;to=12.4f;side=.69f;up=.25f;
        r.Listen=Window(t,2.77f,12.58f,.78f);
        r.Offer=Window(t,3.04f,6.38f,.76f);
        r.Nod=Bump(t,5.1f,.26f)+.68f*Bump(t,5.73f,.22f)+.75f*Bump(t,10.43f,.27f);
        warmth+=.18f*r.Listen;
    }
    else if(kind==Scene::Prize || kind==Scene::Intro)
    {
        const float k=kind==Scene::Prize ? 0.f:22.3f;
        from=k+1.6f;to=k+9.54f;side=.97f;up=-.25f;
        r.Offer=Window(t,k+2.6f,k+8.8f,1.f);
        r.Applause=.6f*Window(t,k+4.f,k+8.f,.88f);
        r.Nod=.64f*Bump(t,k+5.25f,.31f);
    }
    else if(kind==Scene::Bingo || kind==Scene::Finale || kind==Scene::Gallery)
    {
        const bool end=kind==Scene::Finale;
        from=end?3.f:1.f;to=end?8.21f:4.76f;side=.73f;up=.22f;
        r.Offer=.81f*Window(t,from+.47f,to,.72f);
        warmth+=.46f*Window(t,.62f,length-.3f,.95f);
        r.Applause=(end?1.f:.74f)*Window(t,end?7.68f:1.04f,length-.61f,1.22f);
        if(end)r.Stand=Window(t,7.77f,13.43f,1.89f);
        r.Wave=(end?1.f:.54f)*Window(t,length-3.5f,length-.26f,.71f);
    }
    else if(kind==Scene::Review || kind==Scene::Rejected || kind==Scene::Hold)
    {
        r.Listen=Window(t,.27f,length-.3f,.77f);
        from=.66f;to=length-.73f;side=.53f;up=-.71f;
        warmth-=.26f*r.Listen;
        r.Nod=.42f*Bump(t,3.1f,.26f);
    }
    else if(kind==Scene::Game)
    {
        r.Applause=.82f*party;
        r.Offer=.46f*party;
        warmth+=.36f*party;
    }
    const float alias=side==0.f?0.f:Window(t,from,to,.24f);
    const float head=side==0.f?0.f:Window(t-.105f,from,to,.47f);
    const float body=side==0.f?0.f:Window(t-.22f,from,to,.65f);
    r.Eyes=alias*side+(1.f-alias)*cam;
    r.Head=head*side+(1.f-head)*cam*.83f;
    r.Body=body*side+(1.f-body)*cam*.53f;
    r.Pitch=up*head;
    r.Focus=side*head;
    r.Jaw=Sat(m.Open)*(1.f-Sat(m.Seal))*(1.f-.63f*Sat(m.Teeth));
    r.Smile=Sat(warmth+.42f*m.Wide-.57f*m.Round-.2f*m.Seal-.22f*m.Teeth);
    r.Brow=.49f*r.Jaw+.22f*r.Listen+.39f*r.Wave+.23f*r.Offer;
    return r;
}
}

namespace V22Acting
{
struct Position { float X, Y, Yaw; };
struct Feet { float X[2]{}, Y[2]{}, Sink=0; };
inline Position Route(float w,bool back,const float* arc)
{
    w=Sat(w);
    const int index=w>=1.f?15:static_cast<int>(w*16.f);
    const float u=arc[index]+(w*16.f-index)*(arc[index+1]-arc[index]);
    const float v=1.f-u;
    return {(-24.f*v*v-585.f*v*u-483.f*u*u)*u,(-861.f*v*v-738.f*v*u-313.f*u*u)*u,
        std::atan2(287.f*v*v-82.f*v*u+67.f*u*u,8.f*v*v+374.f*v*u+288.f*u*u)-(back?3.14159265f:0.f)};
}
// Project stationary world-space ankle anchors back into the turning body.
// A turn shortens the inside foot's stride and lengthens the outside one.
inline Feet Support(Position body,bool back,float cycle,float gain,const float* arc)
{
    Feet f;
    if (gain<=.0001f) return f;
    const float c=std::cos(body.Yaw),s=std::sin(body.Yaw);
    f.Sink=gain*(3.74f+2.55f*std::cos(12.5663706f*cycle));
    for (int i=0;i<2;++i)
    {
        const float side=i?9.f:-9.f;
        const float phase=cycle+.5f*i-std::floor(cycle+.5f*i);
        const float landing=(cycle-phase+.25f)/7.f;
        const float blend=Ease(2.f*phase-1.f);
        auto Foot=[=](float t) -> Position {
            const Position p=Route(back?1.f-t:t,back,arc);
            return {p.X-side*std::sin(p.Yaw),p.Y+side*std::cos(p.Yaw),p.Yaw};
        };
        const Position a=Foot(landing),b=Foot(landing+1.f/7.f);
        const float x=a.X+blend*(b.X-a.X)-body.X, y=a.Y+blend*(b.Y-a.Y)-body.Y;
        f.X[i]=gain*(c*x+s*y); f.Y[i]=gain*(-s*x+c*y-side);
        const float toe=std::sin(3.14159265f*Sat(2.f*phase-1.f));
        const float up=7.6f*toe*toe*gain;
        const float sq=57.97f*57.97f-f.X[i]*f.X[i]-f.Y[i]*f.Y[i];
        const float needed=58.f-up-std::sqrt(sq>0.f?sq:0.f);
        if(needed>f.Sink) f.Sink=needed;
    }
    return f;
}
}
