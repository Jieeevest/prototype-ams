import { useState } from 'react'
import { Button, Input, Label, Text, TextField, ToggleButton } from 'react-aria-components'
import { useNavigate } from 'react-router'
import { Icon } from '../components/ui/Icon'
import { Callout } from '../components/ui/Panels'
import { cx } from '../lib/cx'
import { signIn } from '../lib/store'

const MODULES = [
  { name: 'AMS ICoFR', desc: 'Internal control over financial reporting (COSO)' },
  { name: 'AMS IT', desc: 'IT audit and general controls (COBIT)' },
]

const FIELD_BOX =
  'flex items-center gap-2 h-12 py-0 px-4 rounded-lg border border-line-strong bg-white text-gray-700 focus-within:border-brand-600 focus-within:shadow-field-focus'
const INPUT = 'flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent font-sans text-14 text-ink'
export function Login() {
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [pn, setPn] = useState('00012345')
  const [password, setPassword] = useState('prototype')
  const [step, setStep] = useState<'password' | 'mfa'>('password')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')

  return (
    <div className="grid grid-cols-[minmax(0,_1.4fr)_minmax(0,_1fr)] max-[900px]:grid-cols-[minmax(0,_1fr)] min-h-screen bg-white font-sans text-ink">
      <section
        aria-label="About AMS"
        className="flex flex-col gap-10 p-12 max-[900px]:gap-6 max-[900px]:py-8 max-[900px]:px-4 bg-brand-900 text-white"
      >
        <header className="flex items-center gap-3">
          <span className="grid place-items-center w-10 h-10 rounded-md bg-white text-brand-900 text-14 font-semibold">AMS</span>
          <span className="flex flex-col">
            <b className="text-14 leading-[20px] font-semibold">Audit Management System</b>
            <span className="text-12 leading-[18px] text-brand-100">Satuan Kerja Audit Intern</span>
          </span>
        </header>

        <div className="flex flex-col gap-6 my-auto max-w-120">
          <h1 className="m-0 text-32 leading-[40px] max-[900px]:text-24 max-[900px]:leading-[32px] font-semibold">
            Internal audit workspace
          </h1>
          <dl className="m-0 flex flex-col max-[900px]:hidden">
            {MODULES.map((m) => (
              <div key={m.name} className="flex flex-col gap-0.5 py-3 border-t border-white/15">
                <dt className="text-14 leading-[20px] font-semibold">{m.name}</dt>
                <dd className="m-0 text-14 leading-[20px] text-brand-100">{m.desc}</dd>
              </div>
            ))}
          </dl>
        </div>

        <p className="m-0 text-12 leading-[18px] text-brand-100">Prototype with fictitious data. Not for production use.</p>
      </section>

      <section aria-label="Sign in" className="grid place-items-center p-12 max-[900px]:py-8 max-[900px]:px-4">
        {step === 'mfa' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!/^\d{6}$/.test(code)) {
                setCodeError('Enter the 6-digit code.')
                return
              }
              signIn()
              navigate('/apps')
            }}
            className="flex flex-col gap-6 w-full max-w-100"
          >
            <div className="flex flex-col gap-2">
              <span className="text-14 leading-[20px] font-medium text-brand-600">Step 2 of 2: Multi-factor authentication</span>
              <h2 className="m-0 text-32 leading-[40px] font-semibold tracking-[-.02em]">Enter verification code</h2>
              <p className="m-0 text-14 leading-[20px] text-gray-700">
                Signing in as <b className="font-semibold text-ink">{pn || '00012345'}</b>. Open your authenticator app and enter the 6-digit code for AMS.
              </p>
            </div>

            <TextField
              value={code}
              onChange={(v) => {
                setCode(v.replace(/\D/g, '').slice(0, 6))
                setCodeError('')
              }}
              name="otp"
              autoComplete="one-time-code"
              autoFocus
              isInvalid={!!codeError}
              className="flex flex-col gap-2"
            >
              <Label className="text-14 leading-[20px] font-medium text-ink">Verification code</Label>
              <div className={cx(FIELD_BOX, codeError && 'border-red-700')}>
                <Icon name="lock" size={20} />
                <Input
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="••••••"
                  className={cx(INPUT, 'text-20 font-semibold tracking-[.5em] placeholder:text-gray-400')}
                />
              </div>
              {codeError ? (
                <Text slot="errorMessage" className="text-12 leading-[18px] text-red-700">
                  {codeError}
                </Text>
              ) : (
                <Text slot="description" className="text-12 leading-[18px] text-gray-700">
                  The code changes every 30 seconds.
                </Text>
              )}
            </TextField>

            <Button
              type="submit"
              className={({ isHovered, isPressed, isFocusVisible }) =>
                cx(
                  'flex items-center justify-center gap-2 h-12 border-0 rounded-lg text-white font-sans text-16 font-semibold cursor-pointer outline-none',
                  isPressed ? 'bg-brand-800' : isHovered ? 'bg-brand-700' : 'bg-brand-600',
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              Verify and continue
              <Icon name="arrow" size={20} />
            </Button>

            <div className="flex items-center justify-between gap-3 text-14 leading-[20px]">
              <Button
                onPress={() => {
                  setStep('password')
                  setCode('')
                  setCodeError('')
                }}
                className={({ isHovered, isFocusVisible }) =>
                  cx(
                    'inline-flex items-center gap-1 p-0 border-0 bg-transparent font-sans text-14 font-medium cursor-pointer outline-none rounded-sm',
                    isHovered ? 'text-ink' : 'text-gray-700',
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                <Icon name="left" size={16} />
                Use another account
              </Button>
            </div>

            <Callout tone="info">
              <b>MFA is simulated.</b> Any 6-digit code works in this prototype. The authenticator provider still needs confirmation
              from BRI IT security.
            </Callout>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setStep('mfa')
            }}
            className="flex flex-col gap-6 w-full max-w-100"
          >
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-32 leading-[40px] font-semibold tracking-[-.02em]">Sign in</h2>
              <p className="m-0 text-14 leading-[20px] text-gray-700">Use your Personal Number and password.</p>
            </div>

            <TextField value={pn} onChange={setPn} name="pn" autoComplete="username" className="flex flex-col gap-2">
              <Label className="text-14 leading-[20px] font-medium text-ink">Personal Number</Label>
              <div className={FIELD_BOX}>
                <Icon name="user" size={20} />
                <Input inputMode="numeric" placeholder="00012345" className={INPUT} />
              </div>
              <Text slot="description" className="text-12 leading-[18px] text-gray-700">
                8 digits, as printed on your staff ID.
              </Text>
            </TextField>

            <TextField
              value={password}
              onChange={setPassword}
              name="pw"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="flex flex-col gap-2"
            >
              <Label className="text-14 leading-[20px] font-medium text-ink">Password</Label>
              <div className={FIELD_BOX}>
                <Icon name="lock" size={20} />
                <Input placeholder="Your BRISTARS password" className={INPUT} />
                <ToggleButton
                  isSelected={showPassword}
                  onChange={setShowPassword}
                  className={({ isHovered, isFocusVisible }) =>
                    cx(
                      'py-1 px-2 border-0 rounded-sm text-brand-600 font-sans text-14 font-semibold cursor-pointer outline-none',
                      isHovered ? 'bg-brand-100' : 'bg-transparent',
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  {showPassword ? 'Hide' : 'Show'}
                </ToggleButton>
              </div>
            </TextField>

            <Button
              type="submit"
              className={({ isHovered, isPressed, isFocusVisible }) =>
                cx(
                  'flex items-center justify-center gap-2 h-12 border-0 rounded-lg text-white font-sans text-16 font-semibold cursor-pointer outline-none',
                  isPressed ? 'bg-brand-800' : isHovered ? 'bg-brand-700' : 'bg-brand-600',
                  isFocusVisible && 'shadow-focus',
                )
              }
            >
              Continue
              <Icon name="arrow" size={20} />
            </Button>

            <Callout tone="info">
              <b>Sign-in is simulated.</b> Any value works in this prototype. The identity source (BRISTARS or HRIS) still needs
              clarification.
            </Callout>
          </form>
        )}
      </section>
    </div>
  )
}
