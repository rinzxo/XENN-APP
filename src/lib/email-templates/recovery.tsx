import * as React from 'react'
import { AuthEmailLayout } from './auth-layout'

interface Props { token: string; siteName?: string; siteUrl?: string; recipient?: string; oldEmail?: string; email?: string; newEmail?: string }

export const RecoveryEmail = ({ token }: Props) => (
  <AuthEmailLayout title="Reset Kata Sandi" description="Masukkan kode berikut di halaman Lupa Sandi Xensyisme untuk membuat kata sandi baru." token={token} />
)

export default RecoveryEmail
