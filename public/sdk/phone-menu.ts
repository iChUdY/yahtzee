import type { Link } from './bridge'

export type PhoneMenuRow = {
  key: string, label: string, icon: string, value: string,
  section: boolean, enabled: boolean, danger: boolean
}
export type PhoneMenuModel = { route: string, revision: string, title: string, rows: PhoneMenuRow[], note: string }

/**
 * Structure, not styling: embed in the game's own themed controller surface.
 * Pass the game's packaged icon renderer. Categories and disabled entries do not emit commands.
 */
export function bindPhoneMenu(root: HTMLElement, link: Link,
  icon: (name: string) => HTMLElement, onWait: (pending: boolean, code?: string) => void = () => {}) {
  let stamp = '', nonce = 0
  return {
    render(model: PhoneMenuModel | null) {
      const state = model ? JSON.stringify(model) : ''
      if (state === stamp) return
      stamp = state
      const generation = ++nonce
      const current = root.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.row : undefined
      root.replaceChildren()
      root.hidden = !model
      if (!model) return
      const heading = document.createElement('h2')
      heading.textContent = model.title
      root.append(heading)
      if (model.note) {
        const note = document.createElement('p'); note.textContent = model.note; root.append(note)
      }
      const list = document.createElement('ul')
      let busy = false
      for (const row of model.rows) {
        const li = document.createElement('li')
        if (row.section) {
          const label = document.createElement('h3')
          label.textContent = row.label
          li.append(label); list.append(li); continue
        }
        const b = document.createElement('button')
        b.type = 'button'; b.dataset.row = row.key; b.disabled = !row.enabled
        if (row.danger) b.dataset.danger = 'true'
        if (row.icon) {
          const picture = icon(row.icon)
          picture.setAttribute('aria-hidden', 'true')
          b.append(picture)
        }
        const label = document.createElement('span'); label.textContent = row.label; b.append(label)
        if (row.value) {
          const value = document.createElement('span'); value.dataset.value = 'true'; value.textContent = row.value; b.append(value)
        }
        b.onclick = () => {
          if (busy || !row.enabled || nonce !== generation) return
          busy = true
          onWait(true)
          void link.action({ op: 'menuAction', route: model.route, revision: model.revision, row: row.key })
            .then(() => { if (nonce === generation) onWait(false) })
            .catch((cause: { code?: string }) => {
              if (nonce !== generation) return
              busy = false; onWait(false, cause?.code)
            })
        }
        li.append(b); list.append(li)
      }
      root.append(list)
      if (current) [...list.querySelectorAll('button')].find((item) => item.dataset.row === current && !item.disabled)?.focus({ preventScroll: true })
      onWait(false)
    },
    suspend() {
      ++nonce
      stamp = ''
      for (const b of root.querySelectorAll('button')) b.disabled = true
      onWait(false)
    },
  }
}
