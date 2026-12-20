import { button, el } from './model'
import { t } from './text'

/** A paper dialog in the leather frame: heading, one way out, and the focus back where it was. */
export class Sheet {
  protected readonly root=el('dialog','detail')
  protected readonly body=el('div','paper')
  private readonly cancel=button('secondary','',()=>this.close())
  private readonly title=el('h2')
  private before?:HTMLElement
  constructor(id:string,private readonly changed:()=>void) {
    this.title.id=id
    this.root.setAttribute('aria-labelledby',id)
    this.root.tabIndex=-1
    const head=el('header','detail-head')
    head.append(this.title,this.cancel)
    this.root.append(head,this.body)
    this.root.addEventListener('cancel',e=>{e.preventDefault();this.close()})
    document.body.append(this.root)
  }
  get open(){return this.root.open}
  protected show(title:string,out=t('close')) {
    this.title.textContent=title
    this.cancel.textContent=out
    if(!this.open){
      this.before=document.activeElement instanceof HTMLElement?document.activeElement:undefined
      this.root.showModal()
      // WebKit rings a button that the page focuses itself, also after a tap: the sheet takes the focus, not its button
      this.root.focus({preventScroll:true})
      this.changed()
    }
    this.body.scrollTop=0
  }
  close() {
    if(!this.open)return
    this.root.close()
    if(this.before?.isConnected)this.before.focus({preventScroll:true})
    this.before=undefined
    this.changed()
  }
}
