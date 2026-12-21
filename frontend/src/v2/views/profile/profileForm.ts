export interface ProfileFormValues {
  prefix: string
  first_name: string
  last_name: string
  nickname: string
  phone_number: string
  email: string
}

export interface ProfileUpdatePayload {
  prefix?: string | null
  first_name?: string
  last_name?: string
  nickname?: string | null
  phone_number?: string | null
  email?: string | null
}

function normOpt(v: string): string | null {
  const t = v.trim()
  return t ? t : null
}

export function buildProfilePatch(
  base: ProfileFormValues,
  next: ProfileFormValues,
): ProfileUpdatePayload {
  const patch: ProfileUpdatePayload = {}
  if (normOpt(base.prefix) !== normOpt(next.prefix)) patch.prefix = normOpt(next.prefix)
  if (base.first_name.trim() !== next.first_name.trim()) patch.first_name = next.first_name.trim()
  if (base.last_name.trim() !== next.last_name.trim()) patch.last_name = next.last_name.trim()
  if (normOpt(base.nickname) !== normOpt(next.nickname)) patch.nickname = normOpt(next.nickname)
  if (normOpt(base.phone_number) !== normOpt(next.phone_number)) {
    patch.phone_number = normOpt(next.phone_number)
  }
  if (normOpt(base.email) !== normOpt(next.email)) patch.email = normOpt(next.email)
  return patch
}
