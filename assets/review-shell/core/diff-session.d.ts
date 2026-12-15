export interface Difference {
 entries: {label:string;beforeElement:Element;afterElement:Element;changes:{property:string;from:string;to:string}[];reasons:string[]}[]
 added:{label:string;afterElement:Element}[]
 removed:{label:string;beforeElement:Element}[]
}
export function createDiffSession(options:{
 getMeasuredFrames:()=>{before:HTMLIFrameElement;after:HTMLIFrameElement}
 getReasons:()=>unknown[]
 onStart:()=>void
 onResult:(diff:Difference|null,message?:string)=>void
}):{attachFrame:(frame:HTMLIFrameElement)=>void;schedule:()=>void}
