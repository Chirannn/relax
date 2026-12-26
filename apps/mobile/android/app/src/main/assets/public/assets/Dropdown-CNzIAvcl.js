import{e as l,r as c,j as t,f as i}from"./index-CVflXc1c.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const f=l("Ellipsis",[["circle",{cx:"12",cy:"12",r:"1",key:"41hilf"}],["circle",{cx:"19",cy:"12",r:"1",key:"1wjl8i"}],["circle",{cx:"5",cy:"12",r:"1",key:"1pcz8c"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const h=l("ListPlus",[["path",{d:"M11 12H3",key:"51ecnj"}],["path",{d:"M16 6H3",key:"1wxfjs"}],["path",{d:"M16 18H3",key:"12xzn7"}],["path",{d:"M18 9v6",key:"1twb98"}],["path",{d:"M21 12h-6",key:"bt1uis"}]]);function b({trigger:o,items:a,align:d="right",className:u}){const[s,n]=c.useState(!1),r=c.useRef(null);return c.useEffect(()=>{if(!s)return;const e=p=>{r.current&&!r.current.contains(p.target)&&n(!1)};return document.addEventListener("mousedown",e),()=>document.removeEventListener("mousedown",e)},[s]),t.jsxs("div",{ref:r,className:i("relative inline-block",u),children:[t.jsx("div",{onClick:()=>n(e=>!e),children:o}),s&&t.jsx("div",{role:"menu",className:i("absolute z-40 mt-1.5 min-w-[180px] bg-[#191919] border border-[#292929] py-1",d==="right"?"right-0":"left-0"),children:a.map(e=>t.jsxs("button",{type:"button",role:"menuitem",disabled:e.disabled,onClick:()=>{e.onSelect(),n(!1)},className:"w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm text-[#FFFFFF] hover:bg-[#222222] disabled:opacity-40 disabled:pointer-events-none",children:[e.icon,t.jsx("span",{children:e.label})]},e.id))})]})}export{b as D,f as E,h as L};
