import { EMBLEMS } from './emblems'
import { glyph } from './icons'
import { avatar, el, type Person, type TitleId } from './model'

/** A title's honey medallion with the TV's own emblem; [blank] is a title not won yet. */
export const medal=(id:TitleId,blank=false)=>glyph(blank?'medal blank':'medal',EMBLEMS[id],2.3)

/** The portrait with the player's sticker, their most frequent title, pinned to its corner. */
export function face(person:Person) {
  const holder=el('span','face')
  holder.append(avatar(person))
  if(person.st&&EMBLEMS[person.st])holder.append(glyph('sticker',EMBLEMS[person.st],2.3))
  return holder
}
