import { useEffect, useState, type ReactNode } from 'react'
import { Button, Input, Label, Text, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components'
import { useNavigate } from 'react-router'
import { Icon } from '../components/ui/Icon'
import { Callout } from '../components/ui/Panels'
import { cx } from '../lib/cx'
import { signIn } from '../lib/store'

const PHASES = [
  {
    n: 1,
    name: 'Planning',
    desc: 'Audit Universe and the annual audit plan.',
    docs: [
      ['Audit Universe', 'Auditable business cycles'],
      ['PAT', 'Annual Audit Plan'],
    ],
  },
  {
    n: 2,
    name: 'Fieldwork',
    desc: 'The electronic working papers, in one flow.',
    docs: [
      ['MAPA', 'Audit Planning Memo'],
      ['KKPA', 'Audit Working Paper'],
      ['KKPT', 'Finding Development Paper'],
      ['PTD', 'Deficiency Severity Assessment'],
      ['LHA', 'Audit Report'],
    ],
  },
  {
    n: 3,
    name: 'Follow-up',
    desc: 'Recommendations, action plans, monitoring.',
    docs: [
      ['Recommendations', 'Recommendations to management'],
      ['Action plans', 'Client remediation plans'],
      ['Monitoring', 'Remediation progress'],
    ],
  },
]

const OUTLINE_CHIP =
  'inline-flex items-center gap-1 h-6 py-0 px-2 rounded-full border border-sky-200 text-white text-12 leading-[18px] whitespace-nowrap'
const FIELD_BOX =
  'flex items-center gap-2 h-12 py-0 px-4 rounded-lg border border-line-strong bg-white text-gray-700 focus-within:border-brand-600 focus-within:shadow-field-focus'
const INPUT = 'flex-1 min-w-0 h-full p-0 border-0 outline-none bg-transparent font-sans text-14 text-ink'
const MFA_METHODS = [
  { id: 'app', label: 'Authenticator app', icon: 'shield', hint: 'Open your authenticator app and enter the 6-digit code for AMS.' },
  { id: 'sms', label: 'SMS', icon: 'send', hint: 'We sent a 6-digit code by SMS to +62 812 •••• 4821.' },
] as const
const RESEND_SECONDS = 30
const COPY_IN = '[animation:ams-copy-in_.5s_cubic-bezier(.215,.61,.355,1)_both] motion-reduce:[animation:none]'
const COPY_IN_LATE = '[animation:ams-copy-in_.5s_cubic-bezier(.215,.61,.355,1)_.08s_both] motion-reduce:[animation:none]'

function Standard({ icon, children }: { icon: string; children: ReactNode }) {
  return (
    <span className={cx(OUTLINE_CHIP, 'font-medium')}>
      <Icon name={icon} size={16} />
      {children}
    </span>
  )
}

function PreparingScreen({ title, detail }: { title: string; detail?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen flex flex-col items-center justify-center gap-3.5 bg-brand-950 [background-image:radial-gradient(#71c5eb2e_1px,_#0000_1.2px)] [background-size:18px_18px] text-white font-sans"
    >
      <div className="relative w-30 h-30 grid place-items-center">
        <span className="absolute rounded-full border inset-0 border-[#71c5eb59] [animation:ams-spin_6s_linear_infinite] motion-reduce:[animation:none]">
          <span className="absolute -top-1 left-14 w-2 h-2 rounded-full bg-sky-300 shadow-[0_0_12px_#71c5eb]" />
        </span>
        <span className="absolute rounded-full border inset-4.5 border-[#a9dcf338] [animation:ams-spin_4s_linear_infinite_reverse] motion-reduce:[animation:none]">
          <span className="absolute -bottom-[3px] left-[39px] w-1.5 h-1.5 rounded-full bg-[#a28bff]" />
        </span>
        <span className="w-13 h-13 rounded-2xl bg-brand-600 grid place-items-center shadow-[0_10px_30px_-8px_#0857c3cc] [animation:ams-seal_1s_cubic-bezier(.37,0,.63,1)_infinite_alternate] motion-reduce:[animation:none]">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M18.7088 3.49534C16.8165 2.55382 14.5009 2 12 2C9.4991 2 7.1835 2.55382 5.29116 3.49534C4.36318 3.95706 3.89919 4.18792 3.4496 4.91378C3 5.63965 3 6.34248 3 7.74814V11.2371C3 16.9205 7.54236 20.0804 10.173 21.4338C10.9067 21.8113 11.2735 22 12 22C12.7265 22 13.0933 21.8113 13.8269 21.4338C16.4576 20.0804 21 16.9205 21 11.2371L21 7.74814C21 6.34249 21 5.63966 20.5504 4.91378C20.1008 4.18791 19.6368 3.95706 18.7088 3.49534Z"
              stroke="#fff"
              strokeWidth="1.6"
            />
            <path
              d="M9 11.5C9 11.5 10.4079 11.7519 11 13.5C11 13.5 12.5 10.5 15 9.5"
              stroke="#fff"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
      <strong className={cx('font-sans text-20 leading-[28px] font-semibold', COPY_IN)}>{title}</strong>
      {detail ? <span className={cx('text-12 text-[#9fb6d6]', COPY_IN_LATE)}>{detail}</span> : null}
    </div>
  )
}

export function Login() {
  const navigate = useNavigate()
  const [phase, setPhase] = useState(2)
  const [showPassword, setShowPassword] = useState(false)
  const [pn, setPn] = useState('00012345')
  const [password, setPassword] = useState('prototype')
  const [entering, setEntering] = useState(false)
  const [step, setStep] = useState<'password' | 'mfa'>('password')
  const [method, setMethod] = useState<'app' | 'sms'>('app')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const [resendIn, setResendIn] = useState(0)
  const current = PHASES[phase - 1]
  const mfa = MFA_METHODS.find((m) => m.id === method) ?? MFA_METHODS[0]

  useEffect(() => {
    if (!resendIn) return
    const timer = window.setTimeout(() => setResendIn(resendIn - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  useEffect(() => {
    if (!entering) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => navigate('/apps'), reduced ? 150 : 950)
    return () => window.clearTimeout(timer)
  }, [entering, navigate])

  if (entering)
    return <PreparingScreen title="Preparing your workspace" detail="Loading roles, approval queues and working papers" />

  return (
    <div className="grid grid-cols-[minmax(0,_1.4fr)_minmax(0,_1fr)] max-[900px]:grid-cols-[minmax(0,_1fr)] min-h-screen bg-white font-sans text-ink">
      <section
        aria-label="About AMS"
        className="flex flex-col justify-between gap-10 p-12 max-[900px]:py-8 max-[900px]:px-4 bg-brand-900 text-white"
      >
        <div className="flex items-center flex-wrap gap-3">
          <span className="grid place-items-center w-10 h-10 rounded-lg bg-white text-brand-900 text-14 font-medium">AMS</span>
          <span className="flex flex-col mr-auto">
            <b className="text-14 leading-[20px] font-semibold">Audit Management System</b>
            <span className="text-12 leading-[18px] text-brand-100">Satuan Kerja Audit Intern BRI</span>
          </span>
          <span className={cx(OUTLINE_CHIP, 'font-semibold')}>Prototype · fictitious data</span>
        </div>

        <div className="flex flex-col gap-5 max-w-160">
          <h1 className="m-0 text-40 leading-[50px] font-semibold tracking-[-.02em]">Calm audits, complete evidence.</h1>
          <p className="m-0 text-14 leading-[20px] text-brand-100">
            One system for testing controls over financial reporting and IT governance, from planning through to follow-up on
            remediation.
          </p>
          <div className="flex flex-wrap gap-2">
            <Standard icon="shield">COSO · ICoFR</Standard>
            <Standard icon="db">COBIT · IT</Standard>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-14 leading-[20px] font-medium text-sky-200">How an audit moves · pick a phase</span>
          <ToggleButtonGroup
            aria-label="Audit phase"
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[String(phase)]}
            onSelectionChange={(keys) => setPhase(Number([...keys][0]))}
            className="grid grid-cols-[repeat(3,_minmax(0,_1fr))] max-[900px]:grid-cols-[minmax(0,_1fr)] gap-2"
          >
            {PHASES.map((p) => (
              <ToggleButton
                key={p.n}
                id={String(p.n)}
                className={({ isSelected, isHovered, isFocusVisible }) =>
                  cx(
                    'flex flex-col items-start gap-3 p-4 rounded-lg border font-sans text-start cursor-pointer outline-none',
                    isSelected
                      ? 'bg-white border-white text-ink'
                      : cx('bg-brand-800 text-white', isHovered ? 'border-sky-200' : 'border-brand-700'),
                    isFocusVisible && 'shadow-focus',
                  )
                }
              >
                {({ isSelected }) => (
                  <>
                    <span className="flex items-center gap-3">
                      <span
                        className={cx(
                          'grid place-items-center w-7 h-7 rounded-full border text-12 font-medium',
                          isSelected ? 'bg-brand-600 border-brand-600 text-white' : 'border-white',
                        )}
                      >
                        {p.n}
                      </span>
                      <b className="text-16 leading-[24px] font-semibold">{p.name}</b>
                    </span>
                    <span className={cx('text-12 leading-[18px]', isSelected ? 'text-gray-700' : 'text-brand-100')}>
                      {p.desc}
                    </span>
                  </>
                )}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
          <div className="flex flex-wrap items-center gap-2 text-12 leading-[18px] text-brand-100">
            <span>Documents in this phase:</span>
            {current.docs.map(([label, title]) => (
              <span key={label} title={title} className={cx(OUTLINE_CHIP, 'font-medium')}>
                {label}
              </span>
            ))}
          </div>
        </div>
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
              setEntering(true)
            }}
            className="flex flex-col gap-6 w-full max-w-100"
          >
            <div className="flex flex-col gap-2">
              <span className="text-14 leading-[20px] font-medium text-brand-600">Step 2 of 2 · Multi-factor authentication</span>
              <h2 className="m-0 text-32 leading-[40px] font-semibold tracking-[-.02em]">Verify it's you.</h2>
              <p className="m-0 text-14 leading-[20px] text-gray-700">
                Signing in as <b className="font-semibold text-ink">{pn || '00012345'}</b>. {mfa.hint}
              </p>
            </div>

            <ToggleButtonGroup
              aria-label="Verification method"
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[method]}
              onSelectionChange={(keys) => {
                setMethod([...keys][0] as 'app' | 'sms')
                setCode('')
                setCodeError('')
                setResendIn([...keys][0] === 'sms' ? RESEND_SECONDS : 0)
              }}
              className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-canvas"
            >
              {MFA_METHODS.map((m) => (
                <ToggleButton
                  key={m.id}
                  id={m.id}
                  className={({ isSelected, isHovered, isFocusVisible }) =>
                    cx(
                      'flex items-center justify-center gap-2 h-9 border-0 rounded-md font-sans text-14 font-medium cursor-pointer outline-none',
                      isSelected ? 'bg-white text-ink shadow-card' : cx('bg-transparent', isHovered ? 'text-ink' : 'text-gray-700'),
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  <Icon name={m.icon} size={16} />
                  {m.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>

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
              {method === 'sms' && (
                <Button
                  isDisabled={resendIn > 0}
                  onPress={() => setResendIn(RESEND_SECONDS)}
                  className={({ isHovered, isDisabled, isFocusVisible }) =>
                    cx(
                      'p-0 border-0 bg-transparent font-sans text-14 font-semibold outline-none rounded-sm',
                      isDisabled ? 'text-gray-500 cursor-default' : cx('text-brand-600 cursor-pointer', isHovered && 'underline'),
                      isFocusVisible && 'shadow-focus',
                    )
                  }
                >
                  {resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
                </Button>
              )}
            </div>

            <Callout tone="info">
              <b>MFA is simulated.</b> Any 6-digit code works in this prototype. The MFA provider (authenticator app, SMS gateway)
              still needs confirmation from BRI IT security.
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
              <span className="text-14 leading-[20px] font-medium text-brand-600">Step 1 of 2 · Sign in with BRISTARS</span>
              <h2 className="m-0 text-32 leading-[40px] font-semibold tracking-[-.02em]">Welcome back.</h2>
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
