import { FIRST, LN10 } from './model.ts'
const supers = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export function power(n: number) {
  return '10'+String(n).split('').map(c=>c==='-'?'⁻':supers[Number(c)]).join('')
}
export function sci(x:number, digits=3) {
  let [m,e] = x.toExponential(digits-1).split('e')
  return (Number(m)===1 ? '' : Number(m)+'·')+power(Number(e))
}
export function timeString(s:number){
  const x = 10 ** (-FIRST - s/LN10)
  return sci(x, 4)
}
export function reading(v:number) {
  if (!v) return '0'
  if (v<.009995 || v>=9999.5) return sci(v)
  if (v>=999.5) return v.toFixed(0)
  return v.toPrecision(3)
}
export function magnification(n:number) {
  if(n>=9999.5) return Math.round(n).toLocaleString('en-US')+'×'
  return (n>=99.95?Math.round(n):n>=9.995?n.toFixed(1):n.toFixed(2))+'×'
}
export function ruler(pixelsPerUnit:number,target:number){
  const n=target/pixelsPerUnit
  const factor=10**Math.floor(Math.log10(n))
  const length=[1,2,5,10].reduce((best,d)=>Math.abs(Math.log(n/(factor*d)))<Math.abs(Math.log(n/(factor*best)))?d:best,1)*factor
  return {label:(length < .00099 ? sci(length,1):String(+length.toPrecision(2)))+' R₀',pixels:length*pixelsPerUnit}
}
