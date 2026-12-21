export default class Fuse<T>{constructor(list:T[],options:Record<string,unknown>);search(q:string):{item:T;score:number}[]}
