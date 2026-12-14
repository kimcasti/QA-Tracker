import { Alert, Button, ConfigProvider, Form, Input, Segmented } from 'antd';
import {
  ArrowLeftOutlined,
  LockOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toApiError } from '../../../config/http';
import { NavyBackdropDecor, PUBLIC_NAVY_SURFACE } from '../../public/components/NavyBackdrop';
import { PublicShell, PUBLIC_CONTAINER } from '../../public/components/PublicShell';
import { useAuthSession } from '../context/AuthSessionProvider';
import { requestPasswordReset, resetPassword, fetchPublicInvitation, readInvitationToken, invitationProofForSubmit, authNavigationTarget } from '../services/authService';
import { translateAuthError } from '../utils/authErrorMessages';
import { AuthAside } from './auth/AuthAside';
import { AuthLegalNotice } from './auth/AuthLegalNotice';
import { usePublicDocumentTitle } from '../../public/hooks/usePublicDocumentTitle';

type AuthMode = 'login' | 'signup' | 'forgot-password' | 'reset-password';

type LoginValues = {
  identifier: string;
  password: string;
};

type SignupValues = {
  username: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  contactNumber: string;
  organizationName: string;
};

type ForgotPasswordValues = {
  email: string;
};

type ResetPasswordValues = {
  password: string;
  passwordConfirmation: string;
};

type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'cancelled';

type InvitationContext = {
  documentId: string;
  email: string;
  organizationName: string;
  roleName: string;
  status: InvitationStatus;
};

const heroCopy = {
  login: {
    title: 'Vuelve a tu centro de calidad.',
    description:
      'Entra a tu workspace para continuar con proyectos, pruebas, bugs, reportes y decisiones operativas.',
  },
  signup: {
    title: 'Empieza a operar tu QA con estructura.',
    description:
      'Registra a tu equipo, crea tu primera organización y entra a un flujo más claro desde el primer proyecto.',
  },
  'forgot-password': {
    title: 'Te ayudamos a volver a entrar.',
    description:
      'Ingresa tu correo y te enviaremos un enlace seguro para crear una nueva contraseña.',
  },
  'reset-password': {
    title: 'Crea una contraseña nueva.',
    description: 'Usa una contraseña segura para recuperar tu acceso y volver a tu workspace.',
  },
} as const;

const marketingPoints = [
  'Trazabilidad real entre funcionalidades, pruebas y bugs',
  'Workspace centralizado para QA, producto y coordinación',
  'Starter gratis y Growth con IA, reportes avanzados y más capacidad',
] as const;

export default function AuthPage() {
  const { login, signup } = useAuthSession();
  const [loginForm] = Form.useForm<LoginValues>();
  const [signupForm] = Form.useForm<SignupValues>();
  const [forgotPasswordForm] = Form.useForm<ForgotPasswordValues>();
  const [resetPasswordForm] = Form.useForm<ResetPasswordValues>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [mode, setMode] = useState<AuthMode>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isInvitationLoading, setIsInvitationLoading] = useState(false);
  const [invitationContext, setInvitationContext] = useState<InvitationContext | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const invitationId = searchParams.get('invitation')?.trim() || '';
  const invitationToken = readInvitationToken(location.hash);
  const requestedMode = searchParams.get('mode');
  const resetCode = searchParams.get('code')?.trim() || '';
  const isResetPasswordRoute = location.pathname === '/reset-password';
  const hasPendingInvitation = invitationContext?.status === 'pending';
  const lockedFieldStyle = hasPendingInvitation
    ? {
        backgroundColor: 'var(--color-qa-bg)',
        color: 'var(--color-qa-secondary)',
        cursor: 'not-allowed' as const,
      }
    : undefined;

  useEffect(() => {
    const searchMode =
      requestedMode === 'signup' || requestedMode === 'login' || requestedMode === 'forgot-password'
        ? requestedMode
        : null;

    if (!invitationId) {
      setInvitationContext(null);
      setIsInvitationLoading(false);
      if (isResetPasswordRoute) {
        setMode('reset-password');
      } else if (searchMode) {
        setMode(searchMode);
      }
      return;
    }

    let isCurrent = true;
    setInvitationContext(null);
    setIsInvitationLoading(true);
    setErrorMessage(null);

    fetchPublicInvitation(invitationId, invitationToken)
      .then(response => {
        if (!isCurrent) return;

        const payload = response.data?.data;
        const nextInvitation: InvitationContext = {
          documentId: String(payload?.documentId || invitationId),
          email: String(payload?.email || ''),
          organizationName: String(payload?.organization?.name || ''),
          roleName: String(payload?.role?.name || 'Viewer'),
          status: (payload?.status || 'pending') as InvitationStatus,
        };

        setInvitationContext(nextInvitation);
        loginForm.setFieldsValue({ identifier: nextInvitation.email });
        signupForm.setFieldsValue({
          email: nextInvitation.email,
          organizationName: nextInvitation.organizationName,
        });
        setMode(isResetPasswordRoute ? 'reset-password' : searchMode || 'signup');
      })
      .catch(error => {
        if (!isCurrent) return;
        setInvitationContext(null);
        setErrorMessage(translateAuthError(toApiError(error).message));
        if (isResetPasswordRoute) {
          setMode('reset-password');
        } else if (searchMode) {
          setMode(searchMode);
        }
      })
      .finally(() => {
        if (isCurrent) setIsInvitationLoading(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [invitationId, invitationToken, isResetPasswordRoute, loginForm, requestedMode, signupForm]);

  useEffect(() => {
    if (!invitationContext) return;

    loginForm.setFieldValue('identifier', invitationContext.email);
    signupForm.setFieldsValue({
      email: invitationContext.email,
      organizationName: invitationContext.organizationName,
    });
  }, [invitationContext, loginForm, signupForm]);

  const activeCopy = useMemo(() => {
    if (hasPendingInvitation && invitationContext && mode === 'signup') {
      return {
        title: `Únete a ${invitationContext.organizationName}.`,
        description: `Crea tu acceso para colaborar como ${invitationContext.roleName} dentro de QA Tracker.`,
      };
    }

    if (hasPendingInvitation && invitationContext && mode === 'login') {
      return {
        title: 'Entra con tu cuenta existente.',
        description: `Inicia sesión con ${invitationContext.email} para sumarte a ${invitationContext.organizationName}.`,
      };
    }

    return heroCopy[mode];
  }, [hasPendingInvitation, invitationContext, mode]);

  const panelCopy = useMemo(() => {
    if (mode === 'forgot-password') {
      return {
        title: 'Recupera tu contraseña',
        description: 'Te enviaremos un enlace de recuperación al correo asociado a tu cuenta.',
        submitLabel: 'Enviar enlace de recuperación',
        helper:
          'Si el correo existe en QA Tracker, recibirás instrucciones para restablecer tu contraseña. Después, vuelve a abrir el enlace original de invitación del correo para aceptar el acceso; otra pestaña no conserva esta invitación.',
      };
    }

    if (mode === 'reset-password') {
      return {
        title: 'Define tu nueva contraseña',
        description:
          'Crea una contraseña nueva para volver a entrar a tu workspace de forma segura.',
        submitLabel: 'Guardar nueva contraseña',
        helper:
          'Cuando la actualices, podrás iniciar sesión con tu nueva contraseña. Para aceptar una invitación, vuelve a abrir el enlace original de invitación del correo.',
      };
    }

    if (mode === 'login') {
      if (hasPendingInvitation && invitationContext) {
        return {
          title: 'Inicia sesión',
          description: `Si ya tienes cuenta, entra con ${invitationContext.email} para aceptar el acceso a ${invitationContext.organizationName}.`,
          submitLabel: 'Entrar y unirme',
          helper:
            '¿Necesitas una cuenta? Cambia a Registro para completar tu acceso con esta invitación.',
        };
      }

      return {
        title: 'Inicia sesión',
        description: 'Usa tus credenciales para continuar con tu workspace.',
        submitLabel: 'Entrar a QA Tracker',
        helper: '¿Necesitas una cuenta? Cambia a Registro y crea tu organización en un solo paso.',
      };
    }

    if (hasPendingInvitation && invitationContext) {
      return {
        title: 'Crea tu cuenta',
        description: `Completa tu usuario y contraseña para unirte a ${invitationContext.organizationName} como ${invitationContext.roleName}.`,
        submitLabel: 'Crear cuenta y unirme',
        helper: '¿Ya tienes una cuenta? Vuelve a Ingresar y usa el mismo correo invitado.',
      };
    }

    return {
      title: 'Crea tu cuenta',
      description:
        'Crea tu usuario administrador y te ayudaremos a poner en marcha tu primera organización.',
      submitLabel: 'Crear organización',
      helper: '¿Ya te registraste? Vuelve a Ingresar y continúa con tu operación QA.',
    };
  }, [hasPendingInvitation, invitationContext, mode]);

  usePublicDocumentTitle(`${panelCopy.title} | QA Tracker`);

  const invitationAlert = useMemo(() => {
    if (!invitationContext) return null;

    if (invitationContext.status === 'pending') {
      return {
        type: 'info' as const,
        message: `Invitación a ${invitationContext.organizationName}`,
        description: `${invitationContext.email} fue invitado como ${invitationContext.roleName}.`,
      };
    }

    const statusLabel =
      invitationContext.status === 'accepted'
        ? 'aceptada'
        : invitationContext.status === 'expired'
          ? 'expirada'
          : 'cancelada';

    return {
      type: 'warning' as const,
      message: `Invitación ${statusLabel}`,
      description: 'Puedes iniciar sesión o registrarte de forma normal si necesitas continuar.',
    };
  }, [invitationContext]);

  const signupInitialValues = useMemo(
    () => ({
      email: invitationContext?.email || '',
      contactNumber: '',
      organizationName: invitationContext?.organizationName || '',
    }),
    [invitationContext],
  );

  const accessHelpAlert = useMemo(() => {
    if (!errorMessage) return null;

    if (errorMessage.includes('Tu organización está inactiva')) {
      return {
        title: 'Organización inactiva',
        description:
          'El acceso del equipo está suspendido temporalmente. Un superadmin debe volver a activar la organización para retomar el trabajo.',
      };
    }

    if (errorMessage.includes('Tu membresía está inactiva')) {
      return {
        title: 'Membresía inactiva',
        description:
          'Tu cuenta existe, pero tu acceso individual fue desactivado. Pide a un administrador de la organización que reactive tu membresía.',
      };
    }

    return null;
  }, [errorMessage]);

  const isStandardAuthMode = mode === 'login' || mode === 'signup';

  const handleLogin = async (values: LoginValues) => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      await login({ ...values, ...invitationProofForSubmit(invitationId, invitationToken, Boolean(hasPendingInvitation)) });
      navigate('/', { replace: true });
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      setErrorMessage(translateAuthError(toApiError(error).message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignup = async (values: SignupValues) => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      await signup({ ...values, ...invitationProofForSubmit(invitationId, invitationToken, Boolean(hasPendingInvitation)) });
      navigate('/', { replace: true });
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      setErrorMessage(translateAuthError(toApiError(error).message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async (values: ForgotPasswordValues) => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);
      await requestPasswordReset(values);
      setSuccessMessage(
        'Si encontramos una cuenta con ese correo, te enviaremos un enlace para recuperar tu contraseña.',
      );
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      setErrorMessage(translateAuthError(toApiError(error).message));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetPassword = async (values: ResetPasswordValues) => {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      setSuccessMessage(null);

      if (!resetCode) {
        throw new Error(
          'El enlace de recuperación no es válido o ya no contiene el código requerido.',
        );
      }

      await resetPassword({
        code: resetCode,
        password: values.password,
        passwordConfirmation: values.passwordConfirmation,
      });

      setSuccessMessage('Tu contraseña fue actualizada. Ahora puedes iniciar sesión con la nueva.');
      resetPasswordForm.resetFields();
      navigate(authNavigationTarget('login', invitationId, invitationToken), { replace: true });
    } catch (error) {
      if (error && typeof error === 'object' && 'errorFields' in error) return;
      setErrorMessage(translateAuthError(toApiError(error).message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PublicShell
      variant="minimal"
      headerAction={
        <Link
          to="/"
          className="inline-flex min-h-11 items-center rounded-sm font-semibold text-qa-primary no-underline underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-qa-accent"
        >
          Volver al inicio
        </Link>
      }
    >
      <div className={`${PUBLIC_NAVY_SURFACE} min-h-[calc(100dvh-4rem)]`}>
        <NavyBackdropDecor variant="acceso" />
        <div
          className={`${PUBLIC_CONTAINER} pointer-events-none grid *:pointer-events-auto pb-16 pt-10 sm:py-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-start lg:gap-12 lg:py-20`}
        >
          <section className={`mx-auto w-full min-w-0 ${mode === 'signup' ? 'max-w-[640px]' : 'max-w-[520px]'} rounded-2xl bg-white p-6 sm:p-8 lg:ml-auto lg:mr-0`}>
            {isStandardAuthMode ? (
              <Segmented<AuthMode>
                block
                size="large"
                value={mode}
                options={[
                  { label: 'Ingresar', value: 'login' },
                  { label: 'Registro', value: 'signup' },
                ]}
                onChange={value => {
                  setMode(value);
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="mb-6"
              />
            ) : (
              <Button
                type="text"
                className="mb-4 h-auto px-0 text-sm font-semibold"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  if (!successMessage) {
                    setSuccessMessage(null);
                  }
                  navigate(authNavigationTarget('login', invitationId, invitationToken), { replace: true });
                }}
              >
                <ArrowLeftOutlined />
                Volver al inicio de sesión
              </Button>
            )}

            <div key={mode} className="qa-view-enter [&_.ant-form-item-label>label]:!h-auto [&_.ant-form-item-explain]:!pb-2 [&_.ant-form-item-explain]:!pt-0.5 [&_.ant-form-item-explain]:!text-sm [&_.ant-form-item-explain]:!leading-5">
            <div className="mb-5 mt-6">
              <h1 className="qa-display m-0 text-[1.75rem] text-qa-text">{panelCopy.title}</h1>
              <p className="m-0 mt-2 text-base leading-6 text-qa-secondary">{panelCopy.description}</p>
            </div>

            {isInvitationLoading ? (
              <Alert
                type="info"
                showIcon
                title="Validando invitación"
                description="Estamos cargando los datos de la organización invitante."
                className="mb-6"
              />
            ) : invitationAlert ? (
              <Alert
                type={invitationAlert.type}
                showIcon
                title={invitationAlert.message}
                description={invitationAlert.description}
                className="mb-6"
              />
            ) : null}

            {errorMessage ? (
              <Alert
                type="error"
                showIcon
                title={accessHelpAlert?.title || errorMessage}
                description={accessHelpAlert?.description}
                className="mb-6"
              />
            ) : null}

            {successMessage ? (
              <Alert type="success" showIcon title={successMessage} className="mb-6" />
            ) : null}

            <ConfigProvider
              theme={{
                token: { controlHeightLG: 44 },
                components: { Form: { itemMarginBottom: 14, verticalLabelPadding: '0 0 4px' } },
              }}
            >
            {mode === 'login' ? (
              <Form
                key={`login-${invitationContext?.documentId || 'default'}`}
                form={loginForm}
                layout="vertical"
                onFinish={handleLogin}
                size="large"
                initialValues={{
                  identifier: invitationContext?.email || '',
                }}
              >
                <Form.Item
                  name="identifier"
                  label="Correo o usuario"
                  rules={[{ required: true, message: 'Ingresa tu correo o tu usuario.' }]}
                >
                  <Input
                    prefix={<UserOutlined className="text-qa-muted" />}
                    placeholder="tu-correo@empresa.com"
                   
                    disabled={hasPendingInvitation}
                    style={lockedFieldStyle}
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label="Contraseña"
                  rules={[{ required: true, message: 'Ingresa tu contraseña.' }]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder="Tu contraseña segura"
                   
                  />
                </Form.Item>
                <div className="mb-4 flex justify-end">
                  <Button
                    type="link"
                    className="h-auto px-0 text-sm font-semibold"
                    onClick={() => {
                      setMode('forgot-password');
                      setErrorMessage(null);
                      setSuccessMessage(null);
                      forgotPasswordForm.setFieldsValue({
                        email: String(loginForm.getFieldValue('identifier') || ''),
                      });
                      navigate(authNavigationTarget('forgot-password', invitationId, invitationToken), { replace: true });
                    }}
                  >
                    Olvidé mi contraseña
                  </Button>
                </div>

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isSubmitting || isInvitationLoading}
                  block size="large" className="mt-2 !h-auto !min-h-12 !whitespace-normal !py-2"
                >
                  {panelCopy.submitLabel}
                </Button>
                <AuthLegalNotice />
              </Form>
            ) : mode === 'forgot-password' ? (
              <Form
                form={forgotPasswordForm}
                layout="vertical"
                onFinish={handleForgotPassword}
                size="large"
              >
                <Form.Item
                  name="email"
                  label="Correo electrónico"
                  rules={[
                    { required: true, message: 'Ingresa tu correo.' },
                    { type: 'email', message: 'Usa un correo válido.' },
                  ]}
                >
                  <Input
                    prefix={<MailOutlined className="text-qa-muted" />}
                    placeholder="tu-correo@empresa.com"
                   
                  />
                </Form.Item>

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isSubmitting}
                  block size="large" className="mt-2 !h-auto !min-h-12 !whitespace-normal !py-2"
                >
                  {panelCopy.submitLabel}
                </Button>
              </Form>
            ) : mode === 'reset-password' ? (
              <Form
                form={resetPasswordForm}
                layout="vertical"
                onFinish={handleResetPassword}
                size="large"
              >
                <Form.Item
                  name="password"
                  label="Nueva contraseña"
                  rules={[
                    { required: true, message: 'Ingresa tu nueva contraseña.' },
                    { min: 6, message: 'Usa al menos 6 caracteres.' },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder="Mínimo 6 caracteres"
                   
                  />
                </Form.Item>
                <Form.Item
                  name="passwordConfirmation"
                  label="Confirma tu nueva contraseña"
                  dependencies={['password']}
                  rules={[
                    { required: true, message: 'Confirma tu nueva contraseña.' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) {
                          return Promise.resolve();
                        }

                        return Promise.reject(new Error('Las contraseñas no coinciden.'));
                      },
                    }),
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder="Repite la nueva contraseña"
                   
                  />
                </Form.Item>

                {!resetCode ? (
                  <Alert
                    type="warning"
                    showIcon
                    title="Enlace incompleto"
                    description="Este enlace no incluye un código válido de recuperación. Solicita uno nuevo desde el inicio de sesión."
                    className="mb-4"
                  />
                ) : null}

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isSubmitting}
                  disabled={!resetCode}
                  block size="large" className="mt-2 !h-auto !min-h-12 !whitespace-normal !py-2"
                >
                  {panelCopy.submitLabel}
                </Button>
              </Form>
            ) : (
              <Form
                key={`signup-${invitationContext?.documentId || 'default'}`}
                form={signupForm}
                layout="vertical"
                onFinish={handleSignup}
                size="large"
                initialValues={signupInitialValues}
              >
                <div className="@container">
                <div className="grid items-start gap-x-4 @[34rem]:grid-cols-2">
                <Form.Item
                  name="username"
                  label="Nombre de usuario"
                  rules={[{ required: true, message: 'Elige un nombre de usuario.' }]}
                >
                  <Input
                    prefix={<UserOutlined className="text-qa-muted" />}
                    placeholder="María"
                   
                  />
                </Form.Item>
                <Form.Item
                  name="email"
                  label="Correo electrónico"
                  rules={[
                    { required: true, message: 'Ingresa tu correo.' },
                    { type: 'email', message: 'Usa un correo válido.' },
                  ]}
                >
                  <Input
                    prefix={<MailOutlined className="text-qa-muted" />}
                    placeholder="maria@empresa.com"
                   
                    disabled={hasPendingInvitation}
                    style={lockedFieldStyle}
                    value={hasPendingInvitation ? invitationContext?.email || '' : undefined}
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label="Contraseña"
                  rules={[
                    { required: true, message: 'Crea una contraseña.' },
                    { min: 6, message: 'Usa al menos 6 caracteres.' },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder="Mínimo 6 caracteres"
                 
                  />
                </Form.Item>
                <Form.Item
                  name="passwordConfirmation"
                  label="Confirmar contraseña"
                  dependencies={['password']}
                  rules={[
                    { required: true, message: 'Confirma tu contraseña.' },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) {
                          return Promise.resolve();
                        }

                        return Promise.reject(new Error('Las contraseñas no coinciden.'));
                      },
                    }),
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder="Repite tu contraseña"
                 
                  />
                </Form.Item>
                <Form.Item
                  name="contactNumber"
                  label="Número de contacto"
                  rules={[
                    { required: true, message: 'Ingresa tu número de contacto.' },
                    {
                      pattern: /^[0-9+\s()-]{7,20}$/,
                      message: 'Usa un número de contacto válido.',
                    },
                  ]}
                >
                  <Input
                    prefix={<UserOutlined className="text-qa-muted" />}
                    placeholder="+57 300 123 4567"
                   
                  />
                </Form.Item>
                <Form.Item
                  name="organizationName"
                  label="Nombre de la organización"
                  rules={[{ required: true, message: 'Ingresa el nombre de tu organización.' }]}
                >
                  <Input
                    prefix={<SafetyCertificateOutlined className="text-qa-muted" />}
                    placeholder="Organización QA"
                   
                    disabled={hasPendingInvitation}
                    style={lockedFieldStyle}
                    value={
                      hasPendingInvitation ? invitationContext?.organizationName || '' : undefined
                    }
                  />
                </Form.Item>
                </div>
                </div>

                <Button
                  type="primary"
                  htmlType="submit"
                  loading={isSubmitting || isInvitationLoading}
                  block size="large" className="mt-2 !h-auto !min-h-12 !whitespace-normal !py-2"
                >
                  {panelCopy.submitLabel}
                </Button>
                <AuthLegalNotice />
              </Form>
            )}
            </ConfigProvider>
            </div>

            <p className="m-0 mt-6 text-sm leading-6 text-qa-secondary">{panelCopy.helper}</p>
          </section>

          <AuthAside
            title={activeCopy.title}
            description={activeCopy.description}
            points={marketingPoints}
          />
        </div>
      </div>
    </PublicShell>
  );
}
