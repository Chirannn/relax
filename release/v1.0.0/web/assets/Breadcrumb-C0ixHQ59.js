import{e as l,j as t,q as r}from"./index-RhbPfRr-.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const o=l("ChevronRight",[["path",{d:"m9 18 6-6-6-6",key:"mthhwq"}]]);function h({items:n,className:c}){return t.jsx("nav",{"aria-label":"Breadcrumb",className:r("flex items-center gap-1.5 text-xs text-[#A0A0A0]",c),children:n.map((e,a)=>{const s=a===n.length-1;return t.jsxs("span",{className:"inline-flex items-center gap-1.5 min-w-0",children:[a>0&&t.jsx(o,{className:"h-3.5 w-3.5 text-[#686868] shrink-0","aria-hidden":"true"}),s||!e.onClick?t.jsx("span",{className:r("truncate",s?"text-[#FFFFFF] font-medium":"text-[#A0A0A0]"),children:e.label}):t.jsx("button",{type:"button",onClick:e.onClick,className:"truncate hover:text-[#FFFFFF] transition-colors relax-focus-ring",children:e.label})]},`${e.label}-${a}`)})})}export{h as B};
