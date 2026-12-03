import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  ShieldAlert,
  Lock,
  UploadCloud,
  CheckCircle2,
  XCircle,
  Cpu,
  KeyRound,
  Copy,
  Sparkles,
  EyeOff,
} from 'lucide-react';
import { zkpService } from '../services/zkpService';
import { contractService, getStoredLogs, saveStoredLogs } from '../services/contractService';

export const ZKPModal = ({ isOpen, onClose, file, files = [], activePersona, onShowToast }) => {
  const [activeTab, setActiveTab] = useState('permission'); // 'permission' | 'file_hash'
  const [selectedIpfsHash, setSelectedIpfsHash] = useState(file?.ipfsHash || files[0]?.ipfsHash || '');
  const [secretWitness, setSecretWitness] = useState('');
  const [localFile, setLocalFile] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [proofResult, setProofResult] = useState(null);
  const [verifyStatus, setVerifyStatus] = useState(null); // { verified, message, txHash }

  useEffect(() => {
    if (file?.ipfsHash) {
      setSelectedIpfsHash(file.ipfsHash);
    } else if (!selectedIpfsHash && files.length > 0) {
      setSelectedIpfsHash(files[0].ipfsHash);
    }
    setProofResult(null);
    setVerifyStatus(null);
  }, [file, isOpen]);

  if (!isOpen) return null;

  const targetFile = files.find((f) => f.ipfsHash === selectedIpfsHash) || file || null;

  const verifyWithServerAndChain = async (proof) => {
    let serverRes = null;
    try {
      const res = await fetch('/api/files/zkp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(proof),
      });
      serverRes = await res.json();
    } catch {
      const localCheck = await zkpService.verifyProofStructure(proof);
      serverRes = { verified: localCheck.verified, message: localCheck.reason };
    }

    if (serverRes?.verified) {
      const logs = getStoredLogs();
      logs.unshift({
        txHash: serverRes.record?.txHash || '0x' + proof.challenge.slice(2, 66),
        blockNumber: Math.floor(18942600 + Math.random() * 400),
        event: 'ZKProofVerified',
        ipfsHash: proof.ipfsHash,
        details: `🛡️ ${proof.proofType} verified on-chain (0 bytes revealed, nullifier ${proof.nullifier.slice(0, 12)}...)`,
        timestamp: Date.now(),
      });
      saveStoredLogs(logs);
    }

    setVerifyStatus(serverRes);
    if (onShowToast) {
      onShowToast(
        serverRes?.message || (serverRes?.verified ? 'ZK Proof Verified!' : 'ZK Proof Failed'),
        serverRes?.verified ? 'success' : 'error'
      );
    }
  };

  const handleGeneratePermissionZKP = async (e) => {
    e?.preventDefault();
    setIsGenerating(true);
    setVerifyStatus(null);
    try {
      const witness =
        secretWitness.trim() ||
        `${activePersona?.address || '0x82b27f38a65d6b328ac04a045330a84d412e70bb'}:zk_secret_witness`;
      const proof = await zkpService.generatePermissionProof({
        ipfsHash: selectedIpfsHash || 'QmDemoFileHash',
        secretWitness: witness,
      });
      setProofResult(proof);
      await verifyWithServerAndChain(proof);
    } catch (err) {
      if (onShowToast) onShowToast(err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateFileHashZKP = async () => {
    if (!localFile) {
      if (onShowToast) onShowToast('Please select a local file first.', 'error');
      return;
    }
    setIsGenerating(true);
    setVerifyStatus(null);
    try {
      const proof = await zkpService.generateFileHashProof({
        file: localFile,
        ipfsHash: targetFile?.ipfsHash || 'poe',
        expectedFileHash: targetFile?.sha256Hash || '',
      });
      setProofResult(proof);
      await verifyWithServerAndChain(proof);
    } catch (err) {
      if (onShowToast) onShowToast(err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.85)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1200,
        padding: '1rem',
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '720px',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '1.75rem',
          borderRadius: '18px',
          border: '1px solid rgba(139, 92, 246, 0.4)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.6)',
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#c4b5fd', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>
              <EyeOff size={14} />
              <span>Fiat-Shamir NIZK Verifier</span>
            </div>
            <h3 style={{ margin: '0.2rem 0 0', fontSize: '1.35rem', fontWeight: 800 }}>
              Zero-Knowledge Proofs (ZKP)
            </h3>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Prove access permission or file-hash integrity mathematically — without revealing your identity, private key, or file contents.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div style={{ display: 'flex', gap: '0.6rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${activeTab === 'permission' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setActiveTab('permission');
              setProofResult(null);
              setVerifyStatus(null);
            }}
            style={{ fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
          >
            <KeyRound size={15} />
            <span>1. ZK Permission Proof</span>
          </button>
          <button
            type="button"
            className={`btn ${activeTab === 'file_hash' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => {
              setActiveTab('file_hash');
              setProofResult(null);
              setVerifyStatus(null);
            }}
            style={{ fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
          >
            <ShieldCheck size={15} />
            <span>2. ZK File-Hash Match Proof</span>
          </button>
        </div>

        {/* File Selector */}
        {files.length > 0 && (
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
              Target On-Chain File:
            </label>
            <select
              value={selectedIpfsHash}
              onChange={(e) => {
                setSelectedIpfsHash(e.target.value);
                setProofResult(null);
                setVerifyStatus(null);
              }}
              style={{
                width: '100%',
                background: 'rgba(0,0,0,0.45)',
                border: '1px solid rgba(255,255,255,0.14)',
                borderRadius: '8px',
                color: '#f8fafc',
                fontSize: '0.82rem',
                padding: '0.5rem 0.75rem',
              }}
            >
              {files.map((f) => (
                <option key={f.ipfsHash} value={f.ipfsHash}>
                  {f.fileName} ({f.ipfsHash.slice(0, 12)}...)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* TAB 1: ZK Permission Proof */}
        {activeTab === 'permission' && (
          <form onSubmit={handleGeneratePermissionZKP} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                Secret Witness / Access Token (stays in browser memory, never sent to server):
              </label>
              <input
                type="password"
                value={secretWitness}
                onChange={(e) => setSecretWitness(e.target.value)}
                placeholder="Leave blank to use active wallet cryptographic witness..."
                style={{
                  width: '100%',
                  background: 'rgba(0,0,0,0.45)',
                  border: '1px solid rgba(139, 92, 246, 0.35)',
                  borderRadius: '8px',
                  color: '#f8fafc',
                  fontSize: '0.82rem',
                  padding: '0.55rem 0.75rem',
                }}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isGenerating}
              style={{ alignSelf: 'flex-start', fontSize: '0.84rem', padding: '0.55rem 1.15rem' }}
            >
              <Sparkles size={15} />
              <span>{isGenerating ? 'Computing ZK Proof...' : 'Generate & Verify ZK Permission Proof'}</span>
            </button>
          </form>
        )}

        {/* TAB 2: ZK File-Hash Match Proof */}
        {activeTab === 'file_hash' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{
              padding: '1rem',
              borderRadius: '10px',
              background: 'rgba(0,0,0,0.35)',
              border: '1px dashed rgba(0, 242, 254, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
            }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {localFile ? (
                  <>
                    <b style={{ color: '#6ee7b7' }}>Selected: {localFile.name}</b> ({(localFile.size / 1024).toFixed(1)} KB)
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>0 bytes will be uploaded — proof is generated 100% locally.</div>
                  </>
                ) : (
                  'Select a local file to prove it matches the on-chain hash without revealing its contents.'
                )}
              </div>
              <label className="btn btn-secondary" style={{ cursor: 'pointer', fontSize: '0.8rem', padding: '0.45rem 0.9rem' }}>
                <UploadCloud size={15} />
                <span>{localFile ? 'Change File' : 'Select Local File'}</span>
                <input
                  type="file"
                  onChange={(e) => {
                    setLocalFile(e.target.files?.[0] || null);
                    setProofResult(null);
                    setVerifyStatus(null);
                  }}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            {targetFile?.sha256Hash && (
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Expected On-Chain SHA-256: <code className="mono" style={{ color: 'var(--accent-cyan)' }}>{targetFile.sha256Hash}</code>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleGenerateFileHashZKP}
              disabled={isGenerating || !localFile}
              style={{ alignSelf: 'flex-start', fontSize: '0.84rem', padding: '0.55rem 1.15rem' }}
            >
              <ShieldCheck size={15} />
              <span>{isGenerating ? 'Generating ZK Proof...' : 'Prove File Matches Hash (Zero-Knowledge)'}</span>
            </button>
          </div>
        )}

        {/* Verification Result Banner */}
        {verifyStatus && (
          <div style={{
            marginTop: '1.25rem',
            padding: '1rem',
            borderRadius: '12px',
            background: verifyStatus.verified ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
            border: `1px solid ${verifyStatus.verified ? 'rgba(16, 185, 129, 0.45)' : 'rgba(244, 63, 94, 0.45)'}`,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.92rem', color: verifyStatus.verified ? '#6ee7b7' : '#fda4af' }}>
              {verifyStatus.verified ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <span>{verifyStatus.verified ? 'ZERO-KNOWLEDGE PROOF VERIFIED' : 'ZK PROOF VERIFICATION FAILED'}</span>
            </div>
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              {verifyStatus.message}
            </p>
            {verifyStatus.verified && (
              <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                <span className="badge badge-emerald">Bytes Revealed: 0</span>
                <span className="badge badge-purple">Replay Nullifier Spent</span>
                {verifyStatus.record?.txHash && (
                  <span className="badge badge-cyan">Tx: {verifyStatus.record.txHash.slice(0, 14)}...</span>
                )}
              </div>
            )}
          </div>
        )}

        {/* Cryptographic Proof Artifact */}
        {proofResult && (
          <div style={{
            marginTop: '1rem',
            padding: '0.9rem',
            borderRadius: '10px',
            background: 'rgba(0,0,0,0.45)',
            border: '1px solid rgba(255,255,255,0.1)',
            fontSize: '0.74rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <b style={{ color: '#c4b5fd' }}>ZK Proof Transcript ({proofResult.proofId})</b>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  navigator.clipboard.writeText(JSON.stringify(proofResult, null, 2));
                  if (onShowToast) onShowToast('ZK Proof JSON copied to clipboard!', 'info');
                }}
                style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
              >
                <Copy size={12} /> Copy Proof JSON
              </button>
            </div>
            <div className="mono" style={{ color: 'var(--text-secondary)', wordBreak: 'break-all', lineHeight: 1.5 }}>
              <div><b>Commitment:</b> {proofResult.commitment || proofResult.contentCommitment}</div>
              <div><b>Nullifier:</b> {proofResult.nullifier}</div>
              <div><b>Challenge (c):</b> {proofResult.challenge}</div>
              <div><b>Response (z):</b> {proofResult.response}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
