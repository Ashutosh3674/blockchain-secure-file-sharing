import React from 'react';
import { useAuth } from '../context/AuthContext';
import { useWeb3 } from '../context/Web3Context';
import { Shield, Lock, Wallet, LogOut, User, CheckCircle, AlertCircle, ExternalLink, Blocks, Search, LayoutDashboard } from 'lucide-react';
import { NotificationsDropdown } from './NotificationsDropdown';
import { ThemeSelector } from './ThemeSelector';

export const Navbar = ({
  onOpenAuth,
  onNavigateHome,
  onOpenSecurity,
  onShowToast,
  onOpenAdmin,
  onOpenTxDetails,
  onNavigateVerify,
  isVerifyPage,
  currentView = 'home',
  onToggleDashboard,
}) => {
  const { user, isAuthenticated, logout } = useAuth();
  const {
    account,
    networkName,
    balance,
    isConnecting,
    hasProvider,
    isMetaMask,
    connectWallet,
    switchAccount,
    disconnectWallet,
  } = useWeb3();

  const truncateAddress = (addr) => {
    if (!addr) return '';
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
  };

  const handleWalletConnect = async () => {
    const res = await connectWallet(false);
    if (res?.success) {
      if (onShowToast) {
        onShowToast(`🦊 MetaMask Connected: ${res.address.slice(0, 6)}...${res.address.slice(-4)}`, 'success');
      }
    } else if (res?.isMetaMaskMissing) {
      if (onShowToast) {
        onShowToast('MetaMask extension not found! Please install MetaMask from metamask.io and refresh.', 'error');
      }
      window.open('https://metamask.io/download/', '_blank', 'noopener,noreferrer');
    } else if (res?.error) {
      if (onShowToast) onShowToast(res.error, 'error');
    }
  };

  const handleSwitchAccount = async () => {
    const res = await switchAccount();
    if (res?.success && onShowToast) {
      onShowToast(`🦊 Switched MetaMask account: ${res.address.slice(0, 6)}...${res.address.slice(-4)}`, 'success');
    } else if (res?.error && onShowToast) {
      onShowToast(res.error, 'info');
    }
  };

  const handleBrandClick = () => {
    if (onNavigateHome) {
      onNavigateHome();
    } else {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new Event('blockshare_navigate'));
    }
  };

  const isAdmin = user?.role === 'admin';

  return (
    <header className="glass-panel" style={{ margin: '1rem 1.5rem', padding: '0.85rem 1.75rem', borderRadius: '16px', position: 'relative', zIndex: 100 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        
        {/* Brand */}
        <div
          onClick={handleBrandClick}
          style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', cursor: 'pointer' }}
          title="Return to Dashboard / Home"
        >
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(0,242,254,0.2) 0%, rgba(79,172,254,0.1) 100%)',
            border: '1px solid rgba(0,242,254,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-cyan)',
            boxShadow: '0 0 15px rgba(0,242,254,0.25)'
          }}>
            <Shield size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '1.25rem', fontWeight: '800', letterSpacing: '-0.03em' }}>
                Block<span className="gradient-text">Share</span>
              </span>
              <span className="badge badge-cyan" style={{ fontSize: '0.65rem' }}>Web3 v1.0</span>
            </div>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: 0 }}>
              Secure File Sharing with Blockchain
            </p>
          </div>
        </div>

        {/* Action Controls & Navigation */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          
          {/* Features & Actions — Strictly rendered ONLY after user logs in */}
          {isAuthenticated && (
            <>
              {/* File Verification Page Button */}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onNavigateVerify}
                title="Open Dedicated File Verification Page (Hash Matching & Tamper Detection)"
                style={{
                  fontSize: '0.8rem',
                  padding: '0.35rem 0.85rem',
                  borderColor: isVerifyPage ? 'var(--accent-cyan)' : 'rgba(0, 242, 254, 0.35)',
                  background: isVerifyPage ? 'rgba(0, 242, 254, 0.2)' : 'rgba(0, 242, 254, 0.08)',
                  color: 'var(--accent-cyan)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontWeight: 600,
                }}
              >
                <Search size={14} />
                <span>🔎 File Verification</span>
              </button>
              
              {/* Transaction Verification Button (Admin Only) */}
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenTxDetails}
                  title="Verify Blockchain Ledger Transactions"
                  style={{
                    fontSize: '0.8rem',
                    padding: '0.35rem 0.85rem',
                    borderColor: 'rgba(56, 189, 248, 0.4)',
                    background: 'rgba(56, 189, 248, 0.08)',
                    color: '#38bdf8',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <Blocks size={14} />
                  <span style={{ fontWeight: 600 }}>⛓️ Verify Tx</span>
                </button>
              )}

              {/* Admin Panel Button (Strictly Restricted to Enterprise Admins) */}
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenAdmin}
                  title="Open Enterprise Admin Dashboard (Users, Suspensions, Storage, Telemetry)"
                  style={{
                    fontSize: '0.8rem',
                    padding: '0.35rem 0.85rem',
                    borderColor: 'rgba(139, 92, 246, 0.45)',
                    background: 'rgba(139, 92, 246, 0.1)',
                    color: '#c084fc',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <Shield size={14} />
                  <span style={{ fontWeight: 600 }}>🧑💼 Admin Panel</span>
                </button>
              )}

              {/* Security Center Button - Strictly Restricted to Admin */}
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenSecurity}
                  title="Open Enterprise Security Control Center (Administrator Only)"
                  style={{
                    fontSize: '0.8rem',
                    padding: '0.35rem 0.85rem',
                    borderColor: 'rgba(0, 242, 254, 0.4)',
                    background: 'rgba(0, 242, 254, 0.08)',
                    color: 'var(--accent-cyan)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                  }}
                >
                  <Shield size={15} />
                  <span style={{ fontWeight: 600 }}>Security Center</span>
                </button>
              )}

              {/* 🔔 Real-Time Notifications Center */}
              <NotificationsDropdown onShowToast={onShowToast} />

              {/* Web3 Network Badge */}
              {networkName && (
                <div className="badge badge-purple" style={{ padding: '0.35rem 0.75rem' }}>
                  <span className="pulse-dot"></span>
                  <span>{networkName}</span>
                </div>
              )}

              {/* Web3 MetaMask Wallet Connect Button */}
              {account ? (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  background: 'rgba(245, 130, 32, 0.12)',
                  border: '1px solid rgba(245, 130, 32, 0.35)',
                  borderRadius: 'var(--radius-full)',
                  padding: '0.35rem 0.85rem',
                  color: '#fca34d'
                }}>
                  <span style={{ fontSize: '0.9rem' }} title={isMetaMask ? 'MetaMask Extension Connected' : 'Web3 Wallet'}>🦊</span>
                  <span className="mono" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                    {truncateAddress(account)}
                  </span>
                  {balance !== null && (
                    <span style={{ fontSize: '0.75rem', color: '#fde68a', opacity: 0.9 }}>
                      ({balance} ETH)
                    </span>
                  )}
                  {isMetaMask && (
                    <button
                      onClick={handleSwitchAccount}
                      title="Switch MetaMask Account"
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: 'none',
                        borderRadius: '4px',
                        color: '#fca34d',
                        cursor: 'pointer',
                        padding: '2px 5px',
                        fontSize: '0.7rem',
                      }}
                    >
                      Switch
                    </button>
                  )}
                  <button
                    onClick={disconnectWallet}
                    title="Disconnect Wallet"
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    &times;
                  </button>
                </div>
              ) : (
                <button
                  className="btn btn-wallet"
                  onClick={handleWalletConnect}
                  disabled={isConnecting}
                  title={hasProvider ? "Connect MetaMask Browser Extension" : "Install or unlock MetaMask extension to connect your wallet"}
                  style={{ fontSize: '0.85rem', padding: '0.45rem 1rem' }}
                >
                  <Wallet size={16} />
                  <span>{isConnecting ? 'Connecting...' : (hasProvider ? '🦊 Connect MetaMask' : '🦊 Install / Connect MetaMask')}</span>
                </button>
              )}
            </>
          )}

          {/* 🎨 Theme Color Palette Selector (Always available) */}
          <ThemeSelector onShowToast={onShowToast} />

          {/* User Authentication Status */}
          {isAuthenticated ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div
                role="button"
                tabIndex={0}
                onClick={onToggleDashboard}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (onToggleDashboard) onToggleDashboard();
                  }
                }}
                title={currentView === 'dashboard' ? 'Currently in Dashboard — Click to view Home page' : `Click to open ${user?.role === 'admin' ? 'Admin' : 'User'} Dashboard`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  background: currentView === 'dashboard'
                    ? (user?.role === 'admin' ? 'rgba(168, 85, 247, 0.16)' : 'rgba(0, 242, 254, 0.14)')
                    : 'rgba(255, 255, 255, 0.05)',
                  border: currentView === 'dashboard'
                    ? (user?.role === 'admin' ? '1px solid rgba(168, 85, 247, 0.65)' : '1px solid var(--accent-cyan)')
                    : '1px solid rgba(255, 255, 255, 0.12)',
                  padding: '0.35rem 0.85rem',
                  borderRadius: 'var(--radius-full)',
                  cursor: 'pointer',
                  boxShadow: currentView === 'dashboard'
                    ? (user?.role === 'admin' ? '0 0 16px rgba(168, 85, 247, 0.3)' : '0 0 16px rgba(0, 242, 254, 0.3)')
                    : 'none',
                  transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  userSelect: 'none',
                }}
              >
                <div style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  background: user?.role === 'admin'
                    ? 'linear-gradient(135deg, #c084fc, #8b5cf6)'
                    : 'linear-gradient(135deg, #00f2fe, #3b82f6)',
                  color: '#050b14',
                  fontWeight: '700',
                  fontSize: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  {user?.name?.[0]?.toUpperCase() || 'U'}
                </div>
                <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>{user?.name}</span>
                <span
                  className={`badge ${user?.role === 'admin' ? 'badge-purple' : 'badge-emerald'}`}
                  style={{ fontSize: '0.68rem', padding: '0.12rem 0.45rem' }}
                >
                  {user?.role === 'admin' ? 'Admin' : 'User'}
                </span>
                <span style={{
                  fontSize: '0.7rem',
                  color: currentView === 'dashboard'
                    ? (user?.role === 'admin' ? '#c084fc' : 'var(--accent-cyan)')
                    : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px',
                  marginLeft: '2px',
                  fontWeight: 600,
                }}>
                  <LayoutDashboard size={12} />
                  <span>{currentView === 'dashboard' ? 'Active' : 'Dashboard'}</span>
                </span>
              </div>

              <button
                className="btn btn-secondary"
                onClick={logout}
                title="Logout"
                style={{ padding: '0.45rem 0.85rem', fontSize: '0.85rem' }}
              >
                <LogOut size={16} />
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                className="btn btn-secondary"
                onClick={() => onOpenAuth('login')}
                style={{ fontSize: '0.88rem', padding: '0.45rem 1.1rem' }}
              >
                Sign In
              </button>
              <button
                className="btn btn-primary"
                onClick={() => onOpenAuth('register')}
                style={{ fontSize: '0.88rem', padding: '0.45rem 1.1rem' }}
              >
                Register
              </button>
            </div>
          )}

        </div>

      </div>
    </header>
  );
};
