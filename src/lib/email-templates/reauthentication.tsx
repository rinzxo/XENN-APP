import * as React from 'react'
import { AuthEmailLayout } from './auth-layout'

interface Props { token: string; siteName?: string; siteUrl?: string; recipient?: string; oldEmail?: string; email?: string; newEmail?: string }

export const ReauthenticationEmail = ({ token }: Props) => (
  <AuthEmailLayout title="Konfirmasi Identitas" description="Gunakan kode berikut untuk mengonfirmasi identitas akun Xensyisme kamu." token={token} />
)

export default ReauthenticationEmail
