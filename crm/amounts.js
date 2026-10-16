(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.WalAmounts=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const SCALE=100000000n;
 function decimal(value,max=18){const s=String(value).trim();if(!/^-?\d+(\.\d+)?$/.test(s)||s.length>60)throw Error('Enter a valid amount');const neg=s.startsWith('-'),parts=(neg?s.slice(1):s).split('.'),fraction=parts[1]||'';if(fraction.length>max)throw Error('Use at most '+max+' decimal places');return {n:BigInt(parts[0]+fraction)*(neg?-1n:1n),scale:10n**BigInt(fraction.length)};}
 function toUnits(value){const d=decimal(value,8);return d.n*SCALE/d.scale;}
 function format(units,places=8){let n=BigInt(units),sign=n<0n?'-':'';if(n<0n)n=-n;const scale=10n**BigInt(places);const fraction=(n%scale).toString().padStart(places,'0').replace(/0+$/,'');return sign+(n/scale).toString()+(fraction?'.'+fraction:'');}
 function fromUsd(value,price){const v=decimal(value,2),p=decimal(price);if(p.n<=0n)throw Error('Market price unavailable');return v.n*SCALE*p.scale/(v.scale*p.n);}
 function toUsd(units,price){const p=decimal(price);let numerator=BigInt(units)*p.n*100n,denominator=SCALE*p.scale;const negative=numerator<0n;if(negative)numerator=-numerator;const cents=(numerator+denominator/2n)/denominator;return format(negative?-cents:cents,2);}
 return {SCALE,toUnits,format,fromUsd,toUsd};
});
