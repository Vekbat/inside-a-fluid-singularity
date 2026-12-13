import { smooth } from './model.ts'

// Schematic Section 2.2 pulses. Each sine has an integer number of periods
// around a full turn. The schematic amplitudes, frequencies and timing are
// chosen to make the sequence visible. None is a fit to the proof's fields.
export const phaseTimes=[0,2.7,7.2,10.8]
export function pulseAt(time:number) {
  const familyMode=time>=phaseTimes[3]
  const stage=familyMode?3:time<phaseTimes[1]?0:time<phaseTimes[2]?1:2
  const gain = Math.exp(-5 * (1-smooth(.55,6.67,time)))
  const loss = Math.exp(-5.75*smooth(7.15,10.8,time))
  const reveal= smooth(10.8,11.74,time)
  return {
    stage,
    strength:familyMode?.92*reveal:gain*loss,
    waveCount:familyMode ? 1.48:.42+3.65*smooth(1.4,10.5,time),
    angle:time*.56,
    reveal,
  }
}
export type Pulse=ReturnType<typeof pulseAt>
export type Family=1|-1

export function wavePhase(pulse:Pulse, family:Family, radial:number, azimuth:number, height:number){
  const frequency=family===1?16:19
  return frequency*(azimuth-pulse.angle) + 2*Math.PI*pulse.waveCount*radial - family*height*5.8
}
export function oscillation(pulse:Pulse, family:Family, radial:number, azimuth:number, height:number){
  return Math.sin(wavePhase(pulse,family,radial,azimuth,height))
}
export function components(signed:number,family:Family){
  return {radial:signed,around:(family===1?.86:1.04)*signed,along:(family===1?.68:-.83)*signed}
}
export function flux(amplitude:number,family:Family) {
  const a=components(amplitude,family)
  return {angular:.5*a.radial*a.around,axial:.5*a.radial*a.along}
}
