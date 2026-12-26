import{f as c,j as e,s as d}from"./index-CAOy98J8.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const i=c("ChevronDown",[["path",{d:"m6 9 6 6 6-6",key:"qrunsl"}]]);function u({label:s,options:t,id:l,className:o,...n}){const r=l??(s?s.toLowerCase().replace(/\s+/g,"-"):void 0);return e.jsxs("div",{className:"flex flex-col gap-1.5 w-full",children:[s&&e.jsx("label",{htmlFor:r,className:"text-xs font-medium text-[#A0A0A0] uppercase tracking-wider",children:s}),e.jsxs("div",{className:"relative",children:[e.jsx("select",{id:r,className:d("h-10 w-full appearance-none bg-[#101010] border border-[#292929] pl-3 pr-9 text-sm text-[#FFFFFF]","hover:border-[#383838] focus:border-[#FFFFFF] focus:outline-none","disabled:opacity-50 disabled:cursor-not-allowed",o),...n,children:t.map(a=>e.jsx("option",{value:a.value,disabled:a.disabled,className:"bg-[#101010] text-[#FFFFFF]",children:a.label},a.value))}),e.jsx(i,{className:"h-4 w-4 text-[#A0A0A0] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none","aria-hidden":"true"})]})]})}export{u as S};
