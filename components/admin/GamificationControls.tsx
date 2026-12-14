import { adjustXpAction, resetPublicProfileAction, toggleAchievementAction, toggleMissionAction } from '@/lib/adminGamificationActions'

function Submit({ label }: { label: string }) {
  return (
    <button type="submit" className="medcess-btn-primary !px-4 !py-2 text-sm">
      {label}
    </button>
  )
}

export function XpAdjustForm() {
  return (
    <form action={adjustXpAction} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-bold">
        Username
        <input name="username" required autoComplete="off" className="medcess-input mt-1" />
      </label>
      <label className="block text-sm font-bold">
        XP change
        <input name="amount" type="number" required step={1} min={-1000} max={1000} className="medcess-input mt-1" />
      </label>
      <label className="block text-sm font-bold sm:col-span-2">
        Reason
        <input name="reason" required minLength={8} className="medcess-input mt-1" placeholder="Why this adjustment is needed" />
      </label>
      <div className="sm:col-span-2">
        <Submit label="Record adjustment" />
      </div>
    </form>
  )
}

export function ProfileResetForm() {
  return (
    <form action={resetPublicProfileAction} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-bold">
        Username
        <input name="username" required autoComplete="off" className="medcess-input mt-1" />
      </label>
      <label className="block text-sm font-bold">
        Reason
        <input name="reason" required minLength={8} className="medcess-input mt-1" />
      </label>
      <div className="sm:col-span-2">
        <Submit label="Make profile private" />
      </div>
    </form>
  )
}

export function CatalogToggle({
  kind,
  items,
}: {
  kind: 'achievement' | 'mission'
  items: { id: string; label: string; enabled: boolean }[]
}) {
  const action = kind === 'achievement' ? toggleAchievementAction : toggleMissionAction
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <label className="block text-sm font-bold sm:col-span-2">
        Item
        <select name="id" className="medcess-input mt-1" required>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.enabled ? 'On' : 'Off'} · {item.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-bold">
        Set to
        <select name="enabled" className="medcess-input mt-1" defaultValue="false">
          <option value="false">Disabled</option>
          <option value="true">Enabled</option>
        </select>
      </label>
      <label className="block text-sm font-bold">
        Reason
        <input name="reason" required minLength={8} className="medcess-input mt-1" />
      </label>
      <div>
        <Submit label="Save" />
      </div>
    </form>
  )
}
