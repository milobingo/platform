#pragma once
#include <cmath>

// The eight bulb circuits follow one clock. Every adjacent pair uses opposite
// phases in blink mode so the whole sign never flashes at once.
namespace V14Bulbs
{
enum class Mode { Auto, Steady, Chase, Blink, Off };
enum class Cue { Idle, Ball, Bingo, Game };
inline float Ease(float x)
{
    if (x<=0.f) return 0.f;
    if (x>=1.f) return 1.f;
    return x*x*(3.f-2.f*x);
}
inline float Power(Mode mode, int zone, float clock, Cue cue, float t, float total, float post)
{
    constexpr float tau=6.28318530718f;
    float blend=1.f;
    if (mode==Mode::Auto)
    {
        clock=t;
        if (cue==Cue::Ball)
        {
            mode=Mode::Chase;
            blend=Ease(t/.24f)*Ease((total-t)/.5f);
        }
        else if (cue==Cue::Bingo || cue==Cue::Game)
        {
            mode=Mode::Blink;
            clock=cue==Cue::Bingo ? t-.6f : post;
            blend=Ease(clock/.28f)*Ease(((cue==Cue::Bingo ? 7.f : 5.f)-clock)/.45f);
        }
        else return 5.f;
    }
    if (mode==Mode::Off) return 0.f;
    if (mode==Mode::Steady || blend<=0.f) return 5.f;
    const bool running=mode==Mode::Chase;
    const float phase=running ? clock*1.5f-zone*.125f : clock+(zone%2)*.5f;
    const float wave=.5f+.5f*std::cos(tau*phase);
    const float power=running ? .18f+8.8f*wave*wave : .14f+7.5f*wave;
    return 5.f+blend*(power-5.f);
}
}
