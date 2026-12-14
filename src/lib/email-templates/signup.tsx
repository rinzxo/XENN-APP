import * as React from 'react'
import { AuthEmailLayout } from './auth-layout'

interface Props { token: string; siteName?: string; siteUrl?: string; recipient?: string; oldEmail?: string; email?: string; newEmail?: string }

export const SignupEmail = ({ token }: Props) => (
  <AuthEmailLayout title="Verifikasi Email Kamu" description="Masukkan kode berikut di halaman Daftar Xensyisme untuk mengaktifkan akunmu." token={token} />
)

export default SignupEmail
