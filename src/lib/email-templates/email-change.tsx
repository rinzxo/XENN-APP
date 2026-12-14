import * as React from 'react'
import { AuthEmailLayout } from './auth-layout'

interface Props { token: string; siteName?: string; siteUrl?: string; recipient?: string; oldEmail?: string; email?: string; newEmail?: string }

export const EmailChangeEmail = ({ token }: Props) => (
  <AuthEmailLayout title="Konfirmasi Perubahan Email" description="Gunakan kode berikut untuk mengonfirmasi perubahan alamat email akun Xensyisme." token={token} />
)

export default EmailChangeEmail
