import { Alert, Button, ConfigProvider, Form, Input, Segmented } from 'antd';
import {
  ArrowLeftOutlined,
  LockOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { toApiError } from '../../../config/http';
import { NavyBackdropDecor, PUBLIC_NAVY_SURFACE } from '../../public/components/NavyBackdrop';
import { PublicShell, PUBLIC_CONTAINER } from '../../public/components/PublicShell';
import { useAuthSession } from '../context/AuthSessionProvider';
import { requestPasswordReset, resetPassword, fetchPublicInvitation, readInvitationToken, invitationProofForSubmit, authNavigationTarget } from '../services/authService';
import { isEmailTakenError, translateAuthError } from '../utils/authErrorMessages';
import { resolveInvitationAuthMode, type AuthMode } from '../utils/invitationAuthMode';
import { isAccessRestrictedError } from '../utils/sessionFailure';
import { AuthAside } from './auth/AuthAside';
import { AuthLegalNotice } from './auth/AuthLegalNotice';
import { usePublicDocumentTitle } from '../../public/hooks/usePublicDocumentTitle';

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
  hasAccount: boolean;
};

// Claves de i18n (textos en `locales/<idioma>/admin.json`): se traducen al pintar.
const heroCopyKeys = {
  login: { title: 'admin.auth.hero.login.title', description: 'admin.auth.hero.login.description' },
  signup: { title: 'admin.auth.hero.signup.title', description: 'admin.auth.hero.signup.description' },
  'forgot-password': {
    title: 'admin.auth.hero.forgot.title',
    description: 'admin.auth.hero.forgot.description',
  },
  'reset-password': {
    title: 'admin.auth.hero.reset.title',
    description: 'admin.auth.hero.reset.description',
  },
} as const;

const marketingPointKeys = ['admin.auth.point1', 'admin.auth.point2', 'admin.auth.point3'] as const;

export default function AuthPage() {
  const { t } = useTranslation();
  const { login, signup, dismissSessionNotice } = useAuthSession();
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
          hasAccount: payload?.hasAccount === true,
        };

        setInvitationContext(nextInvitation);
        loginForm.setFieldsValue({ identifier: nextInvitation.email });
        signupForm.setFieldsValue({
          email: nextInvitation.email,
          organizationName: nextInvitation.organizationName,
        });
        setMode(
          resolveInvitationAuthMode({
            isResetPasswordRoute,
            requestedMode,
            // Solo una invitación pendiente puede llevar al login en lugar del registro.
            hasAccount: nextInvitation.status === 'pending' && nextInvitation.hasAccount,
          }),
        );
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
        title: t('admin.auth.hero.invite.signupTitle', { org: invitationContext.organizationName }),
        description: t('admin.auth.hero.invite.signupDescription', { role: invitationContext.roleName }),
      };
    }

    if (hasPendingInvitation && invitationContext && mode === 'login') {
      return {
        title: t('admin.auth.hero.invite.loginTitle'),
        description: t('admin.auth.hero.invite.loginDescription', {
          email: invitationContext.email,
          org: invitationContext.organizationName,
        }),
      };
    }

    return { title: t(heroCopyKeys[mode].title), description: t(heroCopyKeys[mode].description) };
  }, [hasPendingInvitation, invitationContext, mode, t]);

  const panelCopy = useMemo(() => {
    if (mode === 'forgot-password') {
      return {
        title: t('admin.auth.panel.forgotTitle'),
        description: t('admin.auth.panel.forgotDescription'),
        submitLabel: t('admin.auth.panel.forgotSubmit'),
        helper: t('admin.auth.panel.forgotHelper'),
      };
    }

    if (mode === 'reset-password') {
      return {
        title: t('admin.auth.panel.resetTitle'),
        description: t('admin.auth.panel.resetDescription'),
        submitLabel: t('admin.auth.panel.resetSubmit'),
        helper: t('admin.auth.panel.resetHelper'),
      };
    }

    if (mode === 'login') {
      if (hasPendingInvitation && invitationContext) {
        const { hasAccount } = invitationContext;
        return {
          title: t('admin.auth.panel.loginTitle'),
          description: t(
            hasAccount
              ? 'admin.auth.panel.loginExistingAccountDescription'
              : 'admin.auth.panel.loginInviteDescription',
            { email: invitationContext.email, org: invitationContext.organizationName },
          ),
          submitLabel: t('admin.auth.panel.loginInviteSubmit'),
          helper: t(
            hasAccount
              ? 'admin.auth.panel.loginExistingAccountHelper'
              : 'admin.auth.panel.loginInviteHelper',
          ),
        };
      }

      return {
        title: t('admin.auth.panel.loginTitle'),
        description: t('admin.auth.panel.loginDescription'),
        submitLabel: t('admin.auth.panel.loginSubmit'),
        helper: t('admin.auth.panel.loginHelper'),
      };
    }

    if (hasPendingInvitation && invitationContext) {
      return {
        title: t('admin.auth.panel.signupTitle'),
        description: t('admin.auth.panel.signupInviteDescription', {
          org: invitationContext.organizationName,
          role: invitationContext.roleName,
        }),
        submitLabel: t('admin.auth.panel.signupInviteSubmit'),
        helper: t('admin.auth.panel.signupInviteHelper'),
      };
    }

    return {
      title: t('admin.auth.panel.signupTitle'),
      description: t('admin.auth.panel.signupDescription'),
      submitLabel: t('admin.auth.panel.signupSubmit'),
      helper: t('admin.auth.panel.signupHelper'),
    };
  }, [hasPendingInvitation, invitationContext, mode, t]);

  usePublicDocumentTitle(`${panelCopy.title} | QA Tracker`);

  const invitationAlert = useMemo(() => {
    if (!invitationContext) return null;

    if (invitationContext.status === 'pending') {
      if (mode === 'login' && invitationContext.hasAccount) {
        return {
          type: 'info' as const,
          message: t('admin.auth.invitation.existingAccountTitle'),
          description: t('admin.auth.invitation.existingAccountBody', {
            email: invitationContext.email,
            org: invitationContext.organizationName,
            role: invitationContext.roleName,
          }),
        };
      }

      return {
        type: 'info' as const,
        message: t('admin.auth.invitation.to', { org: invitationContext.organizationName }),
        description: t('admin.auth.invitation.invitedAs', {
          email: invitationContext.email,
          role: invitationContext.roleName,
        }),
      };
    }

    const statusMessage =
      invitationContext.status === 'accepted'
        ? t('admin.auth.invitation.accepted')
        : invitationContext.status === 'expired'
          ? t('admin.auth.invitation.expired')
          : t('admin.auth.invitation.cancelled');

    return {
      type: 'warning' as const,
      message: statusMessage,
      description: t('admin.auth.invitation.normalFlow'),
    };
  }, [invitationContext, mode, t]);

  const signupInitialValues = useMemo(
    () => ({
      email: invitationContext?.email || '',
      contactNumber: '',
      organizationName: invitationContext?.organizationName || '',
    }),
    [invitationContext],
  );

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
      if (isAccessRestrictedError(error)) {
        // Sin invitación ni recuperación en la URL, App muestra la escena de acceso suspendido en lugar del formulario.
        if (!invitationId && !isResetPasswordRoute && requestedMode !== 'forgot-password') return;
        // Con el enlace en la URL App no la muestra: se avisa aquí y se descarta el aviso para que no salte después.
        dismissSessionNotice();
        setErrorMessage(error.message);
        return;
      }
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
      const { message } = toApiError(error);
      // Respaldo si la API no avisó de la cuenta existente: se pasa al login con la invitación.
      if (hasPendingInvitation && isEmailTakenError(message)) {
        setInvitationContext(current => (current ? { ...current, hasAccount: true } : current));
        setMode('login');
        return;
      }
      setErrorMessage(translateAuthError(message));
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
      setSuccessMessage(t('admin.auth.forgotSuccess'));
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
        throw new Error(t('admin.auth.resetLinkInvalid'));
      }

      await resetPassword({
        code: resetCode,
        password: values.password,
        passwordConfirmation: values.passwordConfirmation,
      });

      setSuccessMessage(t('admin.auth.resetSuccess'));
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
          {t('admin.auth.backToHome')}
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
                  { label: t('admin.auth.tabLogin'), value: 'login' },
                  {
                    label: t('admin.auth.tabSignup'),
                    value: 'signup',
                    disabled: hasPendingInvitation && invitationContext?.hasAccount,
                  },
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
                {t('admin.auth.backToLogin')}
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
                title={t('admin.auth.invitation.validatingTitle')}
                description={t('admin.auth.invitation.validatingBody')}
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
                title={errorMessage}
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
                  label={t('admin.auth.label.identifier')}
                  rules={[{ required: true, message: t('admin.auth.rule.identifier') }]}
                >
                  <Input
                    prefix={<UserOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.email')}
                    disabled={hasPendingInvitation}
                    style={lockedFieldStyle}
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label={t('admin.auth.label.password')}
                  rules={[{ required: true, message: t('admin.auth.rule.password') }]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.password')}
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
                    {t('admin.auth.forgotLink')}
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
                  label={t('admin.auth.label.email')}
                  rules={[
                    { required: true, message: t('admin.auth.rule.email') },
                    { type: 'email', message: t('admin.auth.rule.emailValid') },
                  ]}
                >
                  <Input
                    prefix={<MailOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.email')}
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
                  label={t('admin.auth.label.newPassword')}
                  rules={[
                    { required: true, message: t('admin.auth.rule.newPassword') },
                    { min: 6, message: t('admin.auth.rule.minChars') },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.minChars')}
                  />
                </Form.Item>
                <Form.Item
                  name="passwordConfirmation"
                  label={t('admin.auth.label.confirmNew')}
                  dependencies={['password']}
                  rules={[
                    { required: true, message: t('admin.auth.rule.confirmNew') },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) {
                          return Promise.resolve();
                        }

                        return Promise.reject(new Error(t('admin.auth.rule.mismatch')));
                      },
                    }),
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.repeatNew')}
                  />
                </Form.Item>

                {!resetCode ? (
                  <Alert
                    type="warning"
                    showIcon
                    title={t('admin.auth.incompleteLinkTitle')}
                    description={t('admin.auth.incompleteLinkBody')}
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
                  label={t('admin.auth.label.username')}
                  rules={[{ required: true, message: t('admin.auth.rule.username') }]}
                >
                  <Input
                    prefix={<UserOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.username')}
                  />
                </Form.Item>
                <Form.Item
                  name="email"
                  label={t('admin.auth.label.email')}
                  rules={[
                    { required: true, message: t('admin.auth.rule.email') },
                    { type: 'email', message: t('admin.auth.rule.emailValid') },
                  ]}
                >
                  <Input
                    prefix={<MailOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.signupEmail')}
                    disabled={hasPendingInvitation}
                    style={lockedFieldStyle}
                    value={hasPendingInvitation ? invitationContext?.email || '' : undefined}
                  />
                </Form.Item>
                <Form.Item
                  name="password"
                  label={t('admin.auth.label.password')}
                  rules={[
                    { required: true, message: t('admin.auth.rule.createPassword') },
                    { min: 6, message: t('admin.auth.rule.minChars') },
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.minChars')}
                  />
                </Form.Item>
                <Form.Item
                  name="passwordConfirmation"
                  label={t('admin.auth.label.confirmPassword')}
                  dependencies={['password']}
                  rules={[
                    { required: true, message: t('admin.auth.rule.confirmPassword') },
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        if (!value || getFieldValue('password') === value) {
                          return Promise.resolve();
                        }

                        return Promise.reject(new Error(t('admin.auth.rule.mismatch')));
                      },
                    }),
                  ]}
                >
                  <Input.Password
                    prefix={<LockOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.repeatPassword')}
                  />
                </Form.Item>
                <Form.Item
                  name="contactNumber"
                  label={t('admin.auth.label.contact')}
                  rules={[
                    { required: true, message: t('admin.auth.rule.contact') },
                    {
                      pattern: /^[0-9+\s()-]{7,20}$/,
                      message: t('admin.auth.rule.contactValid'),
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
                  label={t('admin.auth.label.organization')}
                  rules={[{ required: true, message: t('admin.auth.rule.organization') }]}
                >
                  <Input
                    prefix={<SafetyCertificateOutlined className="text-qa-muted" />}
                    placeholder={t('admin.auth.placeholder.organization')}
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
            points={marketingPointKeys.map(key => t(key))}
          />
        </div>
      </div>
    </PublicShell>
  );
}
