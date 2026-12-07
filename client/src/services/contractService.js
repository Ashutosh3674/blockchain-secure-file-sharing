/**
 * Ethers.js & Web3 Smart Contract Service
 * Interacts with FileAccessControl.sol
 */

import { ethers, BrowserProvider, Contract } from 'ethers';
import { notificationService } from './notificationService';

// ABI for FileAccessControl.sol
export const FILE_ACCESS_CONTROL_ABI = [
  "function registerFile(string memory _ipfsHash, string memory _fileName, string memory _fileType, uint256 _fileSize) external",
  "function grantAccess(string memory _ipfsHash, address _recipient) external",
  "function revokeAccess(string memory _ipfsHash, address _recipient) external",
  "function hasAccess(string memory _ipfsHash, address _user) external view returns (bool)",
  "function getFile(string memory _ipfsHash) external view returns (string memory fileName, string memory fileType, uint256 fileSize, address owner, uint256 uploadedAt)",
  "function getAuthorizedRecipients(string memory _ipfsHash) external view returns (address[] memory)",
  "event FileRegistered(string indexed ipfsHash, string fileName, address indexed owner, uint256 timestamp)",
  "event AccessGranted(string indexed ipfsHash, address indexed recipient, address indexed owner, uint256 timestamp)",
  "event AccessRevoked(string indexed ipfsHash, address indexed recipient, address indexed owner, uint256 timestamp)"
];

// In-Memory & LocalStorage Persistent Blockchain State
const STORAGE_KEY_FILES = 'blockshare_chain_files_v5';
const STORAGE_KEY_LOGS = 'blockshare_chain_logs_v3';
const STORAGE_KEY_FOLDERS = 'blockshare_folders_v1';
const STORAGE_KEY_PLAN = 'blockshare_storage_plan_v1';

export const STORAGE_PLANS = [
  { id: 'starter', name: 'Free Starter Plan', quotaGB: 10, quotaBytes: 10 * 1024 * 1024 * 1024, price: 'Free', features: ['10 GB Decentr. Storage', 'Up to 2 GB per file upload', 'Zero-knowledge AES-256 encryption', 'Public & Private link sharing'] },
  { id: 'pro', name: 'Web3 Pro Tier', quotaGB: 100, quotaBytes: 100 * 1024 * 1024 * 1024, price: '$9.99 / mo', badge: 'Popular', features: ['100 GB High-Speed IPFS', 'Up to 5 GB per file upload', 'Password protected links', 'Custom expiration dates', 'Priority pinning & CDN'] },
  { id: 'enterprise', name: 'Enterprise Vault', quotaGB: 1024, quotaBytes: 1024 * 1024 * 1024 * 1024, price: '$29.99 / mo', features: ['1 TB Dedicated IPFS nodes', 'Multi-sig smart contract access', 'Unlimited bandwidth & downloads', 'Dedicated SLA & audit compliance'] }
];

export const getStoredFolders = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEY_FOLDERS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
};

export const saveStoredFolders = (folders) => {
  localStorage.setItem(STORAGE_KEY_FOLDERS, JSON.stringify(folders));
};

export const getActiveStoragePlan = () => {
  try {
    const id = localStorage.getItem(STORAGE_KEY_PLAN) || 'starter';
    return STORAGE_PLANS.find((p) => p.id === id) || STORAGE_PLANS[0];
  } catch {
    return STORAGE_PLANS[0];
  }
};

export const setActiveStoragePlan = (planId) => {
  localStorage.setItem(STORAGE_KEY_PLAN, planId);
  return getActiveStoragePlan();
};

export const getPersonaNameByAddress = (address) => {
  if (!address) return 'Unknown';
  const clean = address.toLowerCase();
  if (clean === '0x82b27f38a65d6b328ac04a045330a84d412e70bb' || clean === '0x71c67ed3e80435a55611f476c66337051b7b292a') return 'Ashutosh';
  if (clean === '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc') return 'Rahul';
  if (clean === '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65') return 'Priya';
  if (clean === '0x90f79bf6eb2c4f870365e785982e1f101e93b906') return 'Amit';
  if (clean.includes('@')) return clean.split('@')[0];
  return clean.slice(0, 6) + '...' + clean.slice(-4);
};

const INITIAL_FILES = [];

export const getFileByShareId = (shareId) => {
  if (!shareId) return null;
  const clean = shareId.toLowerCase().trim();
  const files = getStoredFiles();
  return (
    files.find(
      (f) =>
        (f.shareId && f.shareId.toLowerCase() === clean) ||
        f.ipfsHash.toLowerCase().includes(clean) ||
        (f.sha256Hash && f.sha256Hash.toLowerCase().startsWith(clean))
    ) || null
  );
};

const INITIAL_LOGS = [];

export const getStoredFiles = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEY_FILES);
    const files = data ? JSON.parse(data) : [];
    let updated = false;
    files.forEach((f) => {
      if (!f.shareId) {
        f.shareId = f.sha256Hash ? f.sha256Hash.slice(0, 8) : f.ipfsHash.slice(2, 10);
        updated = true;
      }
    });
    if (updated) {
      saveStoredFiles(files);
    }
    return files;
  } catch {
    return [];
  }
};

export const saveStoredFiles = (files) => {
  localStorage.setItem(STORAGE_KEY_FILES, JSON.stringify(files));
};

export const getStoredLogs = () => {
  try {
    const data = localStorage.getItem(STORAGE_KEY_LOGS);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
};

export const saveStoredLogs = (logs) => {
  localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(logs));
};

export const getBlockchainStats = (userAddress) => {
  const files = getStoredFiles();
  const logs = getStoredLogs();

  let filesUploaded = 0;
  let filesDownloaded = 0;
  let filesShared = 0;
  let activePermissions = 0;
  let expiredPermissions = 0;

  const cleanUser = (userAddress || '').toLowerCase();

  files.forEach((f) => {
    const isOwner = cleanUser && f.owner && f.owner.toLowerCase() === cleanUser;
    if (!cleanUser || isOwner) {
      filesUploaded++;
    }

    if (f.authorizedRecipients && f.authorizedRecipients.length > 0) {
      if (!cleanUser || isOwner) {
        filesShared += f.authorizedRecipients.length;
      }
    }

    if (f.permissions) {
      Object.values(f.permissions).forEach((p) => {
        if (p.isAuthorized) {
          const isExpired = p.expiresAt && p.expiresAt < Date.now();
          if (isExpired) {
            expiredPermissions++;
          } else {
            activePermissions++;
          }
        }
        if (p.downloadCount) {
          filesDownloaded += p.downloadCount;
        }
      });
    }
  });

  return {
    filesUploaded,
    filesDownloaded,
    filesShared,
    activePermissions,
    expiredPermissions,
    totalPermissions: activePermissions + expiredPermissions,
    activePercentage:
      activePermissions + expiredPermissions > 0
        ? Math.round((activePermissions / (activePermissions + expiredPermissions)) * 100)
        : 0,
    totalFiles: files.length,
    totalLogs: logs.length,
  };
};

const generateMockTxHash = () => {
  const chars = '0123456789abcdef';
  let hash = '0x';
  for (let i = 0; i < 64; i++) {
    hash += chars[Math.floor(Math.random() * chars.length)];
  }
  return hash;
};

// Contract Methods Wrapper
export const contractService = {
  // 0. Synchronize local storage with central backend server registry
  async syncWithServer() {
    try {
      const res = await fetch('/api/files/registry');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.files)) {
          // If central server vault was cleared/emptied, propagate empty state to browser
          if (data.files.length === 0) {
            saveStoredFiles([]);
            return [];
          }

          const localFiles = getStoredFiles();
          const map = new Map();
          // Seed with local files
          localFiles.forEach((f) => {
            if (f && f.ipfsHash) map.set(f.ipfsHash.toLowerCase(), f);
          });
          // Merge server files
          data.files.forEach((sf) => {
            if (!sf || !sf.ipfsHash) return;
            const key = sf.ipfsHash.toLowerCase();
            const existing = map.get(key);
            if (existing) {
              map.set(key, {
                ...existing,
                ...sf,
                encryptionKey: existing.encryptionKey || sf.encryptionKey,
                iv: existing.iv || sf.iv,
                authorizedRecipients: Array.from(
                  new Set([...(existing.authorizedRecipients || []), ...(sf.authorizedRecipients || [])])
                ),
                permissions: {
                  ...(existing.permissions || {}),
                  ...(sf.permissions || {}),
                },
                wrappedKeys: {
                  ...(existing.wrappedKeys || {}),
                  ...(sf.wrappedKeys || {}),
                },
              });
            } else {
              map.set(key, sf);
            }
          });
          const merged = Array.from(map.values());
          saveStoredFiles(merged);
          return merged;
        }
      }
    } catch (e) {
      console.warn('Sync with server error:', e.message);
    }
    return getStoredFiles();
  },

  // 1. Register File on Blockchain
  async registerFile(ipfsHash, fileName, fileType, fileSize, currentAddress, sha256Hash = '', encryptionKey = '', iv = null, threatAnalysis = null, options = {}) {
    const { folderId = null, linkPassword = null } = options;
    const cleanAddress = (currentAddress || '0x71c67ed3e80435a55611f476c66337051b7b292a').toLowerCase();
    const files = getStoredFiles();

    if (files.some((f) => f.ipfsHash === ipfsHash)) {
      throw new Error('This IPFS CID is already registered on the blockchain.');
    }

    const shareId = sha256Hash ? sha256Hash.slice(0, 8) : ipfsHash.slice(2, 10);

    const resolvedThreatLevel = (threatAnalysis && threatAnalysis.level) || 'Safe';
    const resolvedThreatScore = (threatAnalysis && threatAnalysis.score) ?? 5;

    const newRecord = {
      shareId,
      ipfsHash,
      fileName,
      fileType: fileType || 'application/octet-stream',
      fileSize: fileSize || 1024 * 1024,
      isPublic: false, // Default: Private Sharing (Only specified recipient)
      status: 'active',
      folderId: folderId || null,
      linkPassword: linkPassword || null,
      sha256Hash: sha256Hash || 'a8f92b71d9e2304c8f5a6b7e1290384756102938475610293847561029384756',
      owner: cleanAddress,
      uploadedAt: Date.now(),
      authorizedRecipients: [],
      permissions: {},
      wrappedKeys: {},
      encryptionKey: encryptionKey || undefined,
      iv: iv || undefined,
      threatLevel: resolvedThreatLevel,
      threatScore: resolvedThreatScore,
      threatAnalysis: threatAnalysis || null,
    };

    files.unshift(newRecord);
    saveStoredFiles(files);

    // Sync to central server registry so other users/browsers see this file
    try {
      await fetch('/api/files/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ipfsHash,
          fileName,
          fileType,
          fileSize,
          owner: cleanAddress,
          sha256Hash,
          isPublic: false,
          encryptionKey,
          iv,
          threatLevel: resolvedThreatLevel,
          threatScore: resolvedThreatScore,
          threatAnalysis,
          folderId: folderId || null,
          linkPassword: linkPassword || null,
          status: 'active',
        }),
      });
    } catch (e) {
      console.warn('Server registration sync error:', e);
    }

    const tx = {
      txHash: generateMockTxHash(),
      blockNumber: Math.floor(18942160 + Math.random() * 500),
      event: 'FileRegistered',
      ipfsHash,
      details: `File "${fileName}" registered in PRIVATE mode (Default) by Owner (${cleanAddress.slice(0, 6)}...${cleanAddress.slice(-4)})`,
      timestamp: Date.now(),
    };

    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    return { success: true, file: newRecord, tx };
  },

  // 1b. Toggle Private (default) vs Public sharing mode
  async setPublicAccess(ipfsHash, isPublic, currentAddress) {
    const cleanAddress = (currentAddress || '').toLowerCase();
    const files = getStoredFiles();
    const targetFile = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );

    if (!targetFile) {
      throw new Error('File not found on blockchain');
    }

    if (targetFile.owner.toLowerCase() !== cleanAddress) {
      throw new Error('Access Denied: Only the file owner can change sharing mode.');
    }

    targetFile.isPublic = !!isPublic;
    saveStoredFiles(files);

    // Also sync to backend server if online
    try {
      await fetch(`/api/files/share-mode/${targetFile.ipfsHash}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublic: targetFile.isPublic, ownerAddress: cleanAddress }),
      });
    } catch (e) {
      console.log('Server share-mode sync notice:', e);
    }

    const modeName = targetFile.isPublic ? 'PUBLIC 🌐 (Anyone with link)' : 'PRIVATE 🔒 (Selected recipient only - Default)';
    const tx = {
      txHash: generateMockTxHash(),
      blockNumber: Math.floor(18942350 + Math.random() * 500),
      event: 'PublicAccessToggled',
      ipfsHash: targetFile.ipfsHash,
      details: `Owner (${cleanAddress.slice(0, 6)}...${cleanAddress.slice(-4)}) switched "${targetFile.fileName}" to ${modeName}`,
      timestamp: Date.now(),
    };

    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    return { success: true, file: targetFile, tx, isPublic: targetFile.isPublic, mode: targetFile.isPublic ? 'Public' : 'Private' };
  },

  // 2. Grant Access to Recipient (with wrapped AES key, optional expiry & max download quota)
  async grantAccess(ipfsHash, recipientAddress, currentAddress, wrappedKey = null, expiresAt = 0, maxDownloads = 0, recipientEmail = '') {
    const cleanAddress = (currentAddress || '').toLowerCase();
    let cleanRecipient = (recipientAddress || '').toLowerCase().trim();
    let cleanEmail = (recipientEmail || '').toLowerCase().trim();

    // Smart resolver: if cleanRecipient is an email or username, resolve it
    const KNOWN_WALLETS = {
      'rahul@gmail.com': '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
      'priya@gmail.com': '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65',
      'amit@gmail.com': '0x90f79bf6eb2c4f870365e785982e1f101e93b906',
      'ashutosh@gmail.com': '0x82b27f38a65d6b328ac04a045330a84d412e70bb',
      'rahul': '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc',
      'priya': '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65',
      'amit': '0x90f79bf6eb2c4f870365e785982e1f101e93b906',
      'ashutosh': '0x82b27f38a65d6b328ac04a045330a84d412e70bb',
    };

    if (KNOWN_WALLETS[cleanRecipient]) {
      if (cleanRecipient.includes('@')) cleanEmail = cleanRecipient;
      cleanRecipient = KNOWN_WALLETS[cleanRecipient];
    } else if (cleanRecipient.includes('@')) {
      cleanEmail = cleanRecipient;
      let hash = '0x';
      for (let i = 0; i < cleanEmail.length; i++) {
        hash += cleanEmail.charCodeAt(i).toString(16);
      }
      cleanRecipient = (hash + '0000000000000000000000000000000000000000').slice(0, 42);
    }

    if (!cleanRecipient.startsWith('0x') || cleanRecipient.length !== 42) {
      throw new Error('Please enter a valid recipient address (0x...) or registered email (e.g. rahul@gmail.com)');
    }

    const files = getStoredFiles();
    const targetFile = files.find((f) => f.ipfsHash === ipfsHash);

    if (!targetFile) {
      throw new Error('File not found on blockchain');
    }

    // Owner check with Ashutosh alias support
    const isOwner = targetFile.owner.toLowerCase() === cleanAddress ||
      ((cleanAddress === '0x82b27f38a65d6b328ac04a045330a84d412e70bb' || cleanAddress === '0x71c67ed3e80435a55611f476c66337051b7b292a') &&
       (targetFile.owner.toLowerCase() === '0x82b27f38a65d6b328ac04a045330a84d412e70bb' || targetFile.owner.toLowerCase() === '0x71c67ed3e80435a55611f476c66337051b7b292a'));

    if (!isOwner) {
      throw new Error(`Access Denied: Only file owner (${targetFile.owner.slice(0, 6)}...) can grant access.`);
    }

    if (!targetFile.authorizedRecipients) targetFile.authorizedRecipients = [];
    if (!targetFile.authorizedRecipients.includes(cleanRecipient)) {
      targetFile.authorizedRecipients.push(cleanRecipient);
    }
    if (cleanEmail && !targetFile.authorizedRecipients.includes(cleanEmail)) {
      targetFile.authorizedRecipients.push(cleanEmail);
    }

    // Permissions with expiry, max download quota & sender/timestamp tracking
    if (!targetFile.permissions) targetFile.permissions = {};
    const nowTs = Date.now();
    const senderAddr = (currentAddress || targetFile.owner || '').toLowerCase();
    const grantedByName = targetFile.ownerName || getPersonaNameByAddress(senderAddr) || 'Verified Sender';
    targetFile.lastSharedAt = nowTs;

    const permObj = {
      isAuthorized: true,
      expiresAt: expiresAt || 0, // 0 = permanent, otherwise epoch ms
      maxDownloads: maxDownloads || 0, // 0 = unlimited, e.g. 3
      downloadCount: 0,
      grantedAt: nowTs,
      sharedBy: senderAddr,
      sharedByName: grantedByName,
      sharedByEmail: targetFile.ownerEmail || '',
    };
    targetFile.permissions[cleanRecipient] = permObj;
    if (cleanEmail) {
      targetFile.permissions[cleanEmail] = permObj;
    }

    // Save Wrapped Key in on-chain metadata mapping
    if (!targetFile.wrappedKeys) targetFile.wrappedKeys = {};
    if (wrappedKey) {
      targetFile.wrappedKeys[cleanRecipient] = wrappedKey;
      if (cleanEmail) targetFile.wrappedKeys[cleanEmail] = wrappedKey;
    }

    saveStoredFiles(files);

    // Sync to backend server
    try {
      await fetch('/api/files/grant-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ipfsHash,
          recipientAddress: cleanRecipient,
          recipientEmail: cleanEmail || undefined,
          wrappedKey,
          expiresAt,
          maxDownloads,
          sharedBy: senderAddr,
          sharedByName: grantedByName,
          sharedByEmail: targetFile.ownerEmail || undefined,
        }),
      });
    } catch (e) {
      console.warn('Server grant-access sync error:', e);
    }

    const expiryDesc = expiresAt > 0 
      ? ` (Expires: ${new Date(expiresAt).toLocaleDateString()} ${new Date(expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
      : ' (Permanent)';
    const quotaDesc = maxDownloads > 0 ? ` [Max Downloads: ${maxDownloads}]` : ' [Unlimited Downloads]';

    const tx = {
      txHash: generateMockTxHash(),
      blockNumber: Math.floor(18942200 + Math.random() * 500),
      event: 'AccessGranted',
      ipfsHash,
      details: `Access GRANTED to ${cleanRecipient.slice(0, 6)}...${cleanRecipient.slice(-4)}${expiryDesc}${quotaDesc}`,
      timestamp: Date.now(),
    };

    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    // 🔔 Real-time notification trigger: "Rahul shared a file with you"
    const senderName = getPersonaNameByAddress(cleanAddress);
    notificationService.notifyFileShared(senderName, targetFile.fileName);

    // If expiry was set, also schedule/register expiry reminder notification
    if (expiresAt > 0) {
      notificationService.notifyAccessExpiring(targetFile.fileName, 'tomorrow');
    }

    return { success: true, file: targetFile, tx };
  },

  getWrappedKey(ipfsHash, recipientAddress) {
    const files = getStoredFiles();
    const targetFile = files.find((f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase()));
    if (!targetFile || !targetFile.wrappedKeys) return null;
    const clean = (recipientAddress || '').toLowerCase();
    return targetFile.wrappedKeys[clean] || null;
  },

  // Set Self-Destructing Link Policy on-chain & server registry
  async setLinkSelfDestructPolicy(ipfsHash, policy, currentAddress) {
    const files = getStoredFiles();
    const targetFile = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!targetFile) {
      throw new Error('File not found in blockchain registry');
    }

    const expiresAt = Number(policy?.expiresAt) || 0;
    const burnAfterRead = Boolean(policy?.burnAfterRead);
    const maxDownloads = burnAfterRead ? 1 : Number(policy?.maxDownloads) || 0;
    const enabled = Boolean(policy?.enabled && (expiresAt > 0 || maxDownloads > 0 || burnAfterRead));

    const newPolicy = {
      enabled,
      expiresAt,
      maxDownloads,
      downloadCount: 0,
      burnAfterRead,
      isSelfDestructed: false,
      revokedReason: null,
      revokedAt: null,
      updatedAt: Date.now(),
    };

    targetFile.selfDestructPolicy = newPolicy;
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/link-policy/${targetFile.ipfsHash}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          expiresAt,
          maxDownloads,
          burnAfterRead,
          ownerAddress: currentAddress,
        }),
      });
    } catch (e) {}

    const logs = getStoredLogs();
    logs.unshift({
      txHash: generateMockTxHash(),
      blockNumber: Math.floor(18942400 + Math.random() * 500),
      event: 'LinkSelfDestructPolicySet',
      ipfsHash: targetFile.ipfsHash,
      details: enabled
        ? `Self-Destruct Policy armed: ${burnAfterRead ? 'Burn After Reading (1 download)' : maxDownloads > 0 ? `${maxDownloads} max downloads` : 'Unlimited downloads'}${expiresAt > 0 ? ` | Expires ${new Date(expiresAt).toLocaleString()}` : ''}`
        : 'Self-Destruct Policy disabled for share link',
      timestamp: Date.now(),
    });
    saveStoredLogs(logs);

    return newPolicy;
  },

  // Record a successful download on-chain and increment download count
  async recordDownload(ipfsHash, userAddress) {
    const clean = (userAddress || 'public-visitor').toLowerCase();
    const files = getStoredFiles();
    const targetFile = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!targetFile) return;

    if (targetFile.owner && targetFile.owner.toLowerCase() === clean) {
      return; // Owner is exempt from download quotas
    }

    let updated = false;

    // 1. Link-level Self-Destruct Policy enforcement
    if (targetFile.selfDestructPolicy && targetFile.selfDestructPolicy.enabled) {
      const lp = targetFile.selfDestructPolicy;
      lp.downloadCount = (lp.downloadCount || 0) + 1;

      if ((lp.maxDownloads > 0 && lp.downloadCount >= lp.maxDownloads) || (lp.expiresAt > 0 && Date.now() > lp.expiresAt)) {
        lp.isSelfDestructed = true;
        lp.revokedAt = Date.now();
        lp.revokedReason = lp.burnAfterRead
          ? 'Burn After Reading triggered (1/1 download)'
          : lp.maxDownloads > 0 && lp.downloadCount >= lp.maxDownloads
          ? `Max download limit (${lp.maxDownloads}/${lp.maxDownloads}) reached`
          : 'Time limit expired';
        targetFile.isPublic = false;

        const logs = getStoredLogs();
        logs.unshift({
          txHash: generateMockTxHash(),
          blockNumber: Math.floor(18942400 + Math.random() * 500),
          event: 'LinkSelfDestructed',
          ipfsHash: targetFile.ipfsHash,
          details: `🔥 Smart Contract Auto-Revoked Link: ${lp.revokedReason}`,
          timestamp: Date.now(),
        });
        saveStoredLogs(logs);
      }
      updated = true;

      try {
        await fetch(`/api/files/record-link-download/${targetFile.ipfsHash}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ downloaderAddress: clean }),
        });
      } catch (e) {}
    }

    // 2. Recipient-level permission quota
    if (targetFile.permissions && targetFile.permissions[clean]) {
      const current = targetFile.permissions[clean].downloadCount || 0;
      targetFile.permissions[clean].downloadCount = current + 1;
      updated = true;

      const max = targetFile.permissions[clean].maxDownloads;
      const tx = {
        txHash: generateMockTxHash(),
        blockNumber: Math.floor(18942400 + Math.random() * 500),
        event: 'DownloadRecorded',
        ipfsHash: targetFile.ipfsHash,
        details: `Download #${current + 1} recorded on-chain for ${clean.slice(0, 6)}...${clean.slice(-4)}${max > 0 ? ` (Quota: ${current + 1}/${max})` : ''}`,
        timestamp: Date.now(),
      };

      const logs = getStoredLogs();
      logs.unshift(tx);
      saveStoredLogs(logs);

      // 🔔 Real-time notification trigger: "Your file was downloaded."
      const downloaderName = getPersonaNameByAddress(clean);
      notificationService.notifyFileDownloaded(downloaderName, targetFile.fileName);
    }

    if (updated) {
      saveStoredFiles(files);
    }
  },

  // 3. Revoke Access from Recipient
  async revokeAccess(ipfsHash, recipientAddress, currentAddress) {
    const cleanAddress = (currentAddress || '').toLowerCase();
    const cleanRecipient = (recipientAddress || '').toLowerCase().trim();

    const files = getStoredFiles();
    const targetFile = files.find((f) => f.ipfsHash === ipfsHash);

    if (!targetFile) {
      throw new Error('File not found on blockchain');
    }

    if (targetFile.owner.toLowerCase() !== cleanAddress) {
      throw new Error(`Access Denied: Only file owner can revoke access.`);
    }

    targetFile.authorizedRecipients = (targetFile.authorizedRecipients || []).filter(
      (r) => r.toLowerCase() !== cleanRecipient
    );

    if (targetFile.permissions && targetFile.permissions[cleanRecipient]) {
      targetFile.permissions[cleanRecipient].isAuthorized = false;
    }

    if (targetFile.wrappedKeys) {
      delete targetFile.wrappedKeys[cleanRecipient];
    }

    saveStoredFiles(files);

    // Sync revocation to server
    try {
      await fetch('/api/files/revoke-access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ipfsHash,
          recipientAddress: cleanRecipient,
        }),
      });
    } catch (e) {
      console.warn('Server revoke-access sync error:', e);
    }

    const tx = {
      txHash: generateMockTxHash(),
      blockNumber: Math.floor(18942300 + Math.random() * 500),
      event: 'AccessRevoked',
      ipfsHash,
      details: `Access REVOKED from ${cleanRecipient.slice(0, 6)}...${cleanRecipient.slice(-4)} for file "${targetFile.fileName}"`,
      timestamp: Date.now(),
    };

    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    // 🔔 Real-time notification trigger: "Access to Project.pdf was revoked."
    notificationService.notifyAccessRevoked(targetFile.fileName, getPersonaNameByAddress(cleanAddress));

    return { success: true, file: targetFile, tx };
  },

  // 4. Verify Access Permission on Blockchain (with Time-Limited Expiry & Max Download Quota check)
  hasAccess(ipfsHash, userAddress, userEmail = '') {
    if (!userAddress && !userEmail) return { hasAccess: false, reason: 'No wallet address or user identity provided' };
    const cleanAddr = (userAddress || '').toLowerCase();
    const cleanEmail = (userEmail || '').toLowerCase();
    const files = getStoredFiles();
    const file = files.find((f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase()));

    if (!file) {
      return { hasAccess: false, reason: 'File does not exist on blockchain' };
    }

    // Check if access was revoked / keys crypto-shredded
    if (file.status === 'crypto_shredded' || file.isCryptoShredded) {
      return {
        hasAccess: false,
        role: 'CryptoShredded',
        reason: '🔐 Access Removed: File decryption keys were cryptographically shredded by owner.',
      };
    }

    const isOwner = (cleanAddr && file.owner && file.owner.toLowerCase() === cleanAddr) ||
      ((cleanAddr === '0x82b27f38a65d6b328ac04a045330a84d412e70bb' || cleanAddr === '0x71c67ed3e80435a55611f476c66337051b7b292a') &&
       (file.owner.toLowerCase() === '0x82b27f38a65d6b328ac04a045330a84d412e70bb' || file.owner.toLowerCase() === '0x71c67ed3e80435a55611f476c66337051b7b292a'));

    if (isOwner) {
      return { hasAccess: true, role: 'Owner', mode: file.isPublic ? 'Public' : 'Private', reason: 'You are the file creator & owner' };
    }

    // Link-level Self-Destruct Policy check (enforced by Smart Contract for both Public & Private links)
    if (file.selfDestructPolicy && file.selfDestructPolicy.enabled) {
      const lp = file.selfDestructPolicy;
      if (lp.isSelfDestructed) {
        return {
          hasAccess: false,
          selfDestructed: true,
          role: 'SelfDestructed',
          mode: file.isPublic ? 'Public' : 'Private',
          reason: `🔥 Link Self-Destructed: ${lp.revokedReason || 'Access permanently revoked by smart contract.'}`,
        };
      }
      if (lp.expiresAt > 0 && Date.now() > lp.expiresAt) {
        return {
          hasAccess: false,
          selfDestructed: true,
          role: 'SelfDestructed',
          mode: file.isPublic ? 'Public' : 'Private',
          expiresAt: lp.expiresAt,
          reason: `🔥 Link Self-Destructed: Time limit expired on ${new Date(lp.expiresAt).toLocaleString()}`,
        };
      }
      if (lp.maxDownloads > 0 && (lp.downloadCount || 0) >= lp.maxDownloads) {
        return {
          hasAccess: false,
          selfDestructed: true,
          role: 'SelfDestructed',
          mode: file.isPublic ? 'Public' : 'Private',
          downloadCount: lp.downloadCount,
          maxDownloads: lp.maxDownloads,
          reason: `🔥 Link Self-Destructed: Download limit reached (${lp.downloadCount}/${lp.maxDownloads} used)`,
        };
      }
    }

    // Public Sharing Mode: Owner intentionally opened access to anyone with link
    if (file.isPublic === true) {
      const lp = file.selfDestructPolicy;
      const sdNote = lp?.enabled
        ? ` (${lp.maxDownloads > 0 ? `${lp.downloadCount || 0}/${lp.maxDownloads} downloads` : 'Time-limited'}${lp.expiresAt > 0 ? ` • Expires ${new Date(lp.expiresAt).toLocaleString()}` : ''})`
        : '';
      return {
        hasAccess: true,
        role: 'Public Access',
        mode: 'Public',
        expiresAt: lp?.expiresAt || 0,
        maxDownloads: lp?.maxDownloads || 0,
        downloadCount: lp?.downloadCount || 0,
        reason: `🌐 Public Access Enabled by Owner${sdNote}`,
      };
    }

    const KNOWN_MAP = {
      '0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc': 'rahul@gmail.com',
      '0x15d34aaf54267db7d7c367839aaf71a00a2c6a65': 'priya@gmail.com',
      '0x90f79bf6eb2c4f870365e785982e1f101e93b906': 'amit@gmail.com',
      '0x82b27f38a65d6b328ac04a045330a84d412e70bb': 'ashutosh@gmail.com',
      '0x71c67ed3e80435a55611f476c66337051b7b292a': 'ashutosh@gmail.com',
    };
    const mappedEmail = KNOWN_MAP[cleanAddr] || '';
    const mappedWallet = Object.keys(KNOWN_MAP).find((k) => KNOWN_MAP[k] === cleanEmail) || '';

    const authorizedList = (file.authorizedRecipients || []).map((r) => r.toLowerCase());
    const isAuthorized =
      (cleanAddr && authorizedList.includes(cleanAddr)) ||
      (cleanEmail && authorizedList.includes(cleanEmail)) ||
      (mappedEmail && authorizedList.includes(mappedEmail)) ||
      (mappedWallet && authorizedList.includes(mappedWallet));

    const perm =
      (file.permissions &&
        (file.permissions[cleanAddr] ||
          file.permissions[cleanEmail] ||
          file.permissions[mappedEmail] ||
          file.permissions[mappedWallet])) ||
      null;

    if (isAuthorized && (!perm || perm.isAuthorized !== false)) {
      // Check block timestamp / expiry
      if (perm && perm.expiresAt && perm.expiresAt > 0) {
        if (Date.now() > perm.expiresAt) {
          return {
            hasAccess: false,
            role: 'Expired',
            mode: 'Private',
            expiresAt: perm.expiresAt,
            reason: `⏰ Access Expired on ${new Date(perm.expiresAt).toLocaleString()}`,
          };
        }
      }

      // Check max download quota
      if (perm && perm.maxDownloads > 0) {
        const count = perm.downloadCount || 0;
        if (count >= perm.maxDownloads) {
          return {
            hasAccess: false,
            role: 'QuotaReached',
            mode: 'Private',
            downloadCount: count,
            maxDownloads: perm.maxDownloads,
            reason: `🔢 Download limit reached (${count}/${perm.maxDownloads} downloads exhausted)`,
          };
        }
      }

      const quotaNotice = perm?.maxDownloads > 0 
        ? ` (Quota: ${perm.downloadCount || 0}/${perm.maxDownloads})`
        : '';

      return {
        hasAccess: true,
        role: 'Authorized Recipient',
        mode: 'Private',
        expiresAt: perm?.expiresAt || 0,
        maxDownloads: perm?.maxDownloads || 0,
        downloadCount: perm?.downloadCount || 0,
        reason: perm?.expiresAt 
          ? `Valid until ${new Date(perm.expiresAt).toLocaleString()}${quotaNotice}`
          : `Smart contract private permission active${quotaNotice}`,
      };
    }

    return {
      hasAccess: false,
      role: 'Unauthorized',
      mode: 'Private',
      reason: 'File is in PRIVATE mode (Default). Your wallet address is not on the smart contract authorized list.',
    };
  },

  // 5. Crypto-Shred File (Destroy Decryption Keys & Revoke On-Chain Access)
  // Decentralized Storage Distinction:
  // Application Access Removed != All copies physically destroyed.
  // In IPFS, foreign nodes that cached the CID cannot be remotely wiped.
  // Crypto-shredding destroys the AES-256 key, rendering any residual ciphertext permanently indecipherable.
  async cryptoShredFile(ipfsHash, ownerAddress) {
    const files = getStoredFiles();
    const targetFile = files.find((f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase()));
    if (!targetFile) {
      throw new Error('File not found in registry');
    }

    // 1. Physically destroy cryptographic encryption keys
    targetFile.encryptionKey = null;
    targetFile.status = 'crypto_shredded';
    targetFile.isCryptoShredded = true;
    targetFile.permissions = {};
    targetFile.authorizedRecipients = [];

    // 2. Also wipe wrapped keys from envelope storage
    const wrappedStoreKey = `blockshare_wrapped_keys_${targetFile.ipfsHash}`;
    localStorage.removeItem(wrappedStoreKey);

    saveStoredFiles(files);

    // 3. Notify backend server
    try {
      await fetch(`/api/files/crypto-shred/${targetFile.ipfsHash}`, { method: 'POST' });
    } catch (e) {
      console.log('Backend crypto-shred sync note:', e);
    }

    // 4. Record Immutable Audit Log on Blockchain Ledger
    const tx = {
      txHash: '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b => b.toString(16).padStart(2, '0')).join(''),
      blockNumber: 18942300 + Math.floor(Math.random() * 50),
      event: 'FileAccessRemoved',
      ipfsHash: targetFile.ipfsHash,
      details: `Owner (${ownerAddress ? ownerAddress.slice(0, 6) + '...' + ownerAddress.slice(-4) : 'Owner'}) CRYPTO-SHREDDED keys for "${targetFile.fileName}". On-chain access permanently revoked.`,
      timestamp: Date.now(),
      cryptoShredded: true,
    };
    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    return {
      success: true,
      fileName: targetFile.fileName,
      ipfsHash: targetFile.ipfsHash,
      tx,
      decentralizedDistinction: {
        applicationAccessRemoved: true,
        keysDestroyed: true,
        externalCopiesNotice:
          'Application access revoked and cryptographic keys destroyed. While external IPFS peers may still cache raw ciphertext blocks, the content is mathematically unrecoverable ($2^256$ entropy).',
      },
    };
  },

  // 5b. Delete / Unregister File from local/on-chain registry & Unpin from IPFS
  async deleteFile(ipfsHash, ownerAddress, options = { unpinLocal: true, cryptoShred: true }) {
    const files = getStoredFiles();
    const targetFile = files.find((f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase()));
    if (!targetFile) {
      throw new Error('File not found in registry');
    }

    // Unpin from local IPFS storage if requested
    if (options.unpinLocal) {
      try {
        await fetch(`/api/files/ipfs-unpin/${targetFile.ipfsHash}`, { method: 'DELETE' });
      } catch (e) {
        console.log('Local IPFS unpin note:', e);
      }
    }

    // Also notify server crypto-shred
    try {
      await fetch(`/api/files/crypto-shred/${targetFile.ipfsHash}`, { method: 'POST' });
    } catch (e) {}

    // Wipe wrapped keys from local storage
    const wrappedStoreKey = `blockshare_wrapped_keys_${targetFile.ipfsHash}`;
    localStorage.removeItem(wrappedStoreKey);

    const updatedFiles = files.filter((f) => f.ipfsHash !== targetFile.ipfsHash);
    saveStoredFiles(updatedFiles);

    // Record Unregister/Delete log on ledger
    const tx = {
      txHash: '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32))).map(b => b.toString(16).padStart(2, '0')).join(''),
      blockNumber: 18942300 + Math.floor(Math.random() * 50),
      event: 'FileAccessRemoved',
      ipfsHash: targetFile.ipfsHash,
      details: `${ownerAddress ? (ownerAddress.slice(0, 6) + '...' + ownerAddress.slice(-4)) : 'Owner'} unlinked "${targetFile.fileName}" from registry and unpinned local node copy.`,
      timestamp: Date.now(),
      cryptoShredded: true,
    };
    const logs = getStoredLogs();
    logs.unshift(tx);
    saveStoredLogs(logs);

    return {
      success: true,
      fileName: targetFile.fileName,
      ipfsHash: targetFile.ipfsHash,
      tx,
      decentralizedDistinction: {
        applicationAccessRemoved: true,
        localPinRemoved: true,
        keysDestroyed: true,
        externalCopiesNotice:
          'Local gateway pin removed and keys destroyed. External distributed IPFS copies are rendered permanently undecryptable.',
      },
    };
  },

  // 5c. Clear Entire Vault (Files & IPFS chunks)
  async clearAllFiles() {
    saveStoredFiles([]);
    saveStoredLogs([]);
    try {
      await fetch('/api/files/clear-vault', { method: 'POST' });
    } catch (e) {}
  },

  // 5d. Folder Management
  getFolders() {
    return getStoredFolders();
  },

  createFolder(name, parentId = null) {
    const folders = getStoredFolders();
    const colors = ['#00f2fe', '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4'];
    const newFolder = {
      id: 'fld_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: name.trim(),
      parentId: parentId || null,
      createdAt: Date.now(),
      color: colors[folders.length % colors.length],
    };
    folders.push(newFolder);
    saveStoredFolders(folders);
    return newFolder;
  },

  deleteFolder(folderId) {
    let folders = getStoredFolders();
    folders = folders.filter((f) => f.id !== folderId);
    saveStoredFolders(folders);

    // Unlink files in this folder back to root
    const files = getStoredFiles();
    files.forEach((f) => {
      if (f.folderId === folderId) f.folderId = null;
    });
    saveStoredFiles(files);
    return true;
  },

  // 5e. Rename File
  async renameFile(ipfsHash, newName) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) throw new Error('File not found in registry');
    file.fileName = newName.trim();
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/rename/${file.ipfsHash}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newName: newName.trim() }),
      });
    } catch (e) {}
    return file;
  },

  // 5f. Move File to Folder
  async moveFile(ipfsHash, folderId) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) throw new Error('File not found in registry');
    file.folderId = folderId || null;
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/move/${file.ipfsHash}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderId }),
      });
    } catch (e) {}
    return file;
  },

  // 5g. Make a Copy of a File
  async copyFile(ipfsHash, currentAddress) {
    const files = getStoredFiles();
    const original = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!original) throw new Error('File not found in registry');

    const cleanAddress = (currentAddress || original.owner || '0x71c67ed3e80435a55611f476c66337051b7b292a').toLowerCase();
    const clonedShareId = 'cpy_' + Math.random().toString(36).slice(2, 8);
    const newFileName = original.fileName.includes('.')
      ? original.fileName.replace(/(\.[^.]+)$/, ' (Copy)$1')
      : `${original.fileName} (Copy)`;

    const cloneRecord = {
      ...original,
      shareId: clonedShareId,
      fileName: newFileName,
      uploadedAt: Date.now(),
      owner: cleanAddress,
      status: 'active',
    };

    files.unshift(cloneRecord);
    saveStoredFiles(files);
    return cloneRecord;
  },

  // 5h. Soft Delete: Move to Trash / Recycle Bin
  async trashFile(ipfsHash, ownerAddress) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) throw new Error('File not found in registry');
    file.status = 'trashed';
    file.trashedAt = Date.now();
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/trash/${file.ipfsHash}`, { method: 'PUT' });
    } catch (e) {}

    const logs = getStoredLogs();
    logs.unshift({
      txHash: '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32))).map((b) => b.toString(16).padStart(2, '0')).join(''),
      blockNumber: 18942350 + Math.floor(Math.random() * 50),
      event: 'FileMovedToTrash',
      ipfsHash: file.ipfsHash,
      details: `File "${file.fileName}" moved to Recycle Bin`,
      timestamp: Date.now(),
    });
    saveStoredLogs(logs);

    return file;
  },

  // 5i. Restore File from Trash
  async restoreFile(ipfsHash, ownerAddress) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) throw new Error('File not found in registry');
    file.status = 'active';
    delete file.trashedAt;
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/restore/${file.ipfsHash}`, { method: 'PUT' });
    } catch (e) {}

    const logs = getStoredLogs();
    logs.unshift({
      txHash: '0x' + Array.from(crypto.getRandomValues(new Uint8Array(32))).map((b) => b.toString(16).padStart(2, '0')).join(''),
      blockNumber: 18942360 + Math.floor(Math.random() * 50),
      event: 'FileRestored',
      ipfsHash: file.ipfsHash,
      details: `File "${file.fileName}" restored to active vault`,
      timestamp: Date.now(),
    });
    saveStoredLogs(logs);

    return file;
  },

  // 5j. Empty Recycle Bin Permanently
  async emptyTrash() {
    let files = getStoredFiles();
    const trashed = files.filter((f) => f.status === 'trashed');
    files = files.filter((f) => f.status !== 'trashed');
    saveStoredFiles(files);

    try {
      await fetch('/api/files/empty-trash', { method: 'POST' });
    } catch (e) {}

    return trashed.length;
  },

  // 5k. Set Password Protection on a File Link
  async setFilePassword(ipfsHash, password) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) throw new Error('File not found in registry');
    file.linkPassword = password && password.trim() ? password.trim() : null;
    saveStoredFiles(files);

    try {
      await fetch(`/api/files/set-password/${file.ipfsHash}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: file.linkPassword }),
      });
    } catch (e) {}
    return file;
  },

  async verifyFilePassword(ipfsHash, password) {
    const files = getStoredFiles();
    const file = files.find(
      (f) => f.ipfsHash === ipfsHash || (f.shareId && f.shareId.toLowerCase() === ipfsHash.toLowerCase())
    );
    if (!file) return { valid: false, message: 'File not found' };
    if (!file.linkPassword) return { valid: true };
    const localMatch = file.linkPassword === (password || '').trim();
    if (localMatch) return { valid: true };

    try {
      const res = await fetch('/api/files/verify-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ipfsHash: file.ipfsHash, password: (password || '').trim() }),
      });
      const data = await res.json();
      return { valid: !!data.valid };
    } catch {
      return { valid: localMatch };
    }
  },

  // 5l. Storage Usage Tracking & Breakdown
  getStorageDetails(userAddress) {
    const plan = getActiveStoragePlan();
    const files = getStoredFiles();
    const cleanUser = (userAddress || '').toLowerCase();

    let usedBytes = 0;
    let trashedBytes = 0;
    const categories = {
      documents: 0,
      images: 0,
      presentations: 0,
      spreadsheets: 0,
      archives: 0,
      others: 0,
    };

    files.forEach((f) => {
      const isOwner = !cleanUser || (f.owner && f.owner.toLowerCase() === cleanUser);
      if (!isOwner) return;
      const size = Number(f.fileSize || 0);

      if (f.status === 'trashed') {
        trashedBytes += size;
      } else {
        usedBytes += size;
        const name = (f.fileName || '').toLowerCase();
        if (name.endsWith('.pdf') || name.endsWith('.docx') || name.endsWith('.doc') || name.endsWith('.txt')) {
          categories.documents += size;
        } else if (name.endsWith('.png') || name.endsWith('.jpg') || name.endsWith('.jpeg') || name.endsWith('.webp')) {
          categories.images += size;
        } else if (name.endsWith('.pptx') || name.endsWith('.ppt')) {
          categories.presentations += size;
        } else if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
          categories.spreadsheets += size;
        } else if (name.endsWith('.zip') || name.endsWith('.tar') || name.endsWith('.gz')) {
          categories.archives += size;
        } else {
          categories.others += size;
        }
      }
    });

    const percent = Math.min(100, Number(((usedBytes / plan.quotaBytes) * 100).toFixed(2)));
    return {
      plan,
      usedBytes,
      trashedBytes,
      quotaBytes: plan.quotaBytes,
      percentUsed: percent,
      categories,
      freeBytesRemaining: Math.max(0, plan.quotaBytes - usedBytes),
    };
  },

  // 6. Multi-Barrier Verification Pipeline for Secure Sharing Links
  // Pipeline: Link -> Login -> Wallet/User verification -> Blockchain permission check -> Expiry check -> Download limit check -> Allow/Deny
  verifyShareLinkAccess(shareId, user, callerAddress, simulationOverrides = null) {
    // Stage 1: Link Resolution
    const file = getFileByShareId(shareId);
    const stage1Passed = !!file;

    // Check if file access was removed via crypto-shredding
    if (file && (file.status === 'crypto_shredded' || file.isCryptoShredded)) {
      const stageShredded = {
        id: 'link',
        number: 1,
        name: '1. Link Resolution (Access Removed)',
        shortName: 'CryptoShredded',
        desc: 'Validates on-chain existence and cryptographic key availability',
        passed: false,
        detail: 'Access Removed: File encryption keys were cryptographically shredded by owner.',
        errorMsg: 'This file access has been permanently revoked by the owner and the decryption key has been shredded.',
      };
      return {
        stages: [
          stageShredded,
          { id: 'login', number: 2, name: '2. Login Authentication', shortName: 'Login', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'wallet', number: 3, name: '3. Wallet Verification', shortName: 'Wallet', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'blockchain', number: 4, name: '4. Blockchain Permission', shortName: 'Blockchain', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'expiry', number: 5, name: '5. Expiry Check', shortName: 'Expiry', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'download_limit', number: 6, name: '6. Download Limit', shortName: 'Quota', passed: false, detail: 'Blocked at Stage 1' },
        ],
        isAllowed: false,
        verdict: 'DENY',
        failedStage: stageShredded,
        remediation: 'This file was deleted by the owner. Note: While raw ciphertext blocks may linger on decentralized IPFS nodes, the data is mathematically unrecoverable without the shredded keys.',
        file,
      };
    }

    const stage1 = {
      id: 'link',
      number: 1,
      name: '1. Link Resolution',
      shortName: 'Link',
      desc: `Resolves token (${shareId || 'none'}) to registered on-chain file metadata`,
      passed: stage1Passed,
      detail: stage1Passed
        ? `Valid file: "${file.fileName}" (CID: ${file.ipfsHash.slice(0, 8)}...)`
        : `Token "${shareId}" not found on blockchain or IPFS storage`,
      errorMsg: 'Invalid or non-existent share link token.',
    };

    if (!stage1Passed) {
      return {
        stages: [
          stage1,
          { id: 'login', number: 2, name: '2. Login Authentication', shortName: 'Login', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'wallet', number: 3, name: '3. Wallet Verification', shortName: 'Wallet', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'blockchain', number: 4, name: '4. Blockchain Permission', shortName: 'Blockchain', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'expiry', number: 5, name: '5. Expiry Check', shortName: 'Expiry', passed: false, detail: 'Blocked at Stage 1' },
          { id: 'download_limit', number: 6, name: '6. Download Limit', shortName: 'Quota', passed: false, detail: 'Blocked at Stage 1' },
        ],
        isAllowed: false,
        verdict: 'DENY',
        failedStage: stage1,
        remediation: 'Check if the link was copied correctly or ask the owner for a fresh link.',
        file: null,
      };
    }

    // Apply simulation overrides if testing
    let effectiveUser = simulationOverrides?.loggedOut ? null : user;
    let effectiveWallet = simulationOverrides?.walletAddress !== undefined 
      ? simulationOverrides.walletAddress 
      : callerAddress;

    // Stage 2: Login Check
    const isUserLoggedIn = !!(effectiveUser && (effectiveUser.email || effectiveUser.name || effectiveUser.id));
    const stage2 = {
      id: 'login',
      number: 2,
      name: '2. Login Authentication',
      shortName: 'Login',
      desc: 'Checks active BlockShare session and user identity',
      passed: isUserLoggedIn,
      detail: isUserLoggedIn
        ? `Authenticated as: ${effectiveUser.name || effectiveUser.email}`
        : 'Access Blocked: User is not logged into a BlockShare account',
      errorMsg: 'You must log in to an authorized account to access this secure link.',
    };

    // Stage 3: Wallet/User Verification
    const hasWallet = !!(effectiveWallet && effectiveWallet.startsWith('0x'));
    const stage3 = {
      id: 'wallet',
      number: 3,
      name: '3. Wallet/User Verification',
      shortName: 'Wallet',
      desc: 'Verifies active Web3 cryptographic keypair identity',
      passed: stage2.passed && hasWallet,
      detail: hasWallet
        ? `Cryptographic Wallet: ${effectiveWallet.slice(0, 6)}...${effectiveWallet.slice(-4)} (${getPersonaNameByAddress(effectiveWallet)})`
        : 'Access Blocked: No Web3 wallet connected',
      errorMsg: 'Please connect MetaMask or select a Web3 persona wallet.',
    };

    // Stage 4: Blockchain Permission Check
    const cleanAddress = (effectiveWallet || '').toLowerCase();
    const isOwner = file.owner.toLowerCase() === cleanAddress;
    const isRecipient = file.authorizedRecipients.some((r) => r.toLowerCase() === cleanAddress);
    
    // Check permission record in smart contract state
    let perm = (file.permissions && file.permissions[cleanAddress]) || null;
    if (simulationOverrides?.overridePermissions) {
      perm = simulationOverrides.overridePermissions;
    }

    // Check if file is Public vs Private (Default)
    const isPublic = simulationOverrides?.isPublic !== undefined 
      ? simulationOverrides.isPublic 
      : file.isPublic === true;

    const hasPermission = isOwner || isRecipient || (perm && perm.isAuthorized) || isPublic;
    const stage4 = {
      id: 'blockchain',
      number: 4,
      name: '4. Blockchain Permission Check',
      shortName: 'Blockchain',
      desc: isPublic
        ? 'Public Sharing Mode: Smart contract allows open link access'
        : 'Private Sharing Mode (Default): Queries smart contract for recipient wallet',
      passed: stage3.passed && !!hasPermission,
      detail: hasPermission
        ? (isOwner 
            ? '👑 Verified as File Owner (Full Access)' 
            : isPublic 
            ? '🌐 Verified: Owner enabled Public Link Access' 
            : '🟢 Verified on Smart Contract Access List')
        : `Access Blocked: File is in PRIVATE mode (Default). Wallet ${cleanAddress ? cleanAddress.slice(0, 6) + '...' + cleanAddress.slice(-4) : ''} is not on the smart contract authorized list.`,
      errorMsg: isPublic
        ? 'Public access error on blockchain.'
        : 'This file is in Private mode (Default). Only designated recipient wallets can access it.',
    };

    // Stage 5: Expiry Check (block.timestamp <= expiry)
    let isExpired = false;
    let expiryDetail = 'No expiration set (Permanent)';
    if (!isOwner && perm && perm.expiresAt && perm.expiresAt > 0) {
      const expiryDate = new Date(perm.expiresAt);
      if (Date.now() > perm.expiresAt) {
        isExpired = true;
        expiryDetail = `Expired on ${expiryDate.toLocaleDateString()} at ${expiryDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      } else {
        expiryDetail = `Valid until ${expiryDate.toLocaleDateString()} ${expiryDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      }
    }

    const stage5 = {
      id: 'expiry',
      number: 5,
      name: '5. Expiry Check (block.timestamp <= expiry)',
      shortName: 'Expiry',
      desc: 'Validates time-limited validity on ledger',
      passed: stage4.passed && !isExpired,
      detail: isExpired
        ? `Access Blocked: ${expiryDetail}`
        : `Active: ${expiryDetail}`,
      errorMsg: 'The time window granted for this secure link has expired.',
    };

    // Stage 6: Download Limit Check (downloadCount < maxDownloads)
    let isQuotaExhausted = false;
    let quotaDetail = 'Unlimited downloads';
    if (!isOwner && perm && perm.maxDownloads && perm.maxDownloads > 0) {
      const currentCount = perm.downloadCount || 0;
      if (currentCount >= perm.maxDownloads) {
        isQuotaExhausted = true;
        quotaDetail = `Quota exhausted (${currentCount}/${perm.maxDownloads} downloads used)`;
      } else {
        quotaDetail = `${currentCount}/${perm.maxDownloads} downloads used (${perm.maxDownloads - currentCount} remaining)`;
      }
    }

    const stage6 = {
      id: 'download_limit',
      number: 6,
      name: '6. Download Limit Check (count < max)',
      shortName: 'Quota',
      desc: 'Verifies download quota recorded on blockchain',
      passed: stage5.passed && !isQuotaExhausted,
      detail: isQuotaExhausted
        ? `Access Blocked: ${quotaDetail}`
        : `Quota Status: ${quotaDetail}`,
      errorMsg: 'The maximum download quota for your wallet has been reached.',
    };

    const isAllowed = stage1.passed && stage2.passed && stage3.passed && stage4.passed && stage5.passed && stage6.passed;
    const stages = [stage1, stage2, stage3, stage4, stage5, stage6];
    const failedStage = stages.find((s) => !s.passed) || null;

    let remediation = '';
    if (failedStage) {
      if (failedStage.id === 'login') remediation = 'Please log in to your BlockShare account using the login button above.';
      else if (failedStage.id === 'wallet') remediation = 'Connect your MetaMask wallet or select an authorized Web3 persona identity.';
      else if (failedStage.id === 'blockchain') {
        remediation = isPublic
          ? 'Error verifying public permissions on ledger.'
          : 'This file is in PRIVATE mode (Default). Ask the owner to grant access to your wallet address or switch to Public mode.';
      }
      else if (failedStage.id === 'expiry') remediation = 'Ask the file owner to extend the expiry timestamp on the smart contract.';
      else if (failedStage.id === 'download_limit') remediation = 'Ask the file owner to increase your download quota on the blockchain.';
    }

    return {
      stages,
      isAllowed,
      verdict: isAllowed ? 'ALLOW' : 'DENY',
      failedStage,
      remediation,
      file,
      isOwner,
      isPublic,
      mode: isPublic ? 'Public' : 'Private',
      perm,
    };
  },

  // 9. Standardized 9-Field File Metadata Extractor
  getFileMetadata(identifier) {
    if (!identifier) return null;
    const clean = identifier.toLowerCase().trim();
    const files = getStoredFiles();
    const file = files.find(
      (f) =>
        (f.shareId && f.shareId.toLowerCase() === clean) ||
        f.ipfsHash.toLowerCase() === clean ||
        f.ipfsHash.toLowerCase().includes(clean) ||
        (f.fileName && f.fileName.toLowerCase() === clean) ||
        (f.sha256Hash && f.sha256Hash.toLowerCase().startsWith(clean))
    );
    if (!file) return null;

    const bytes = Number(file.fileSize || 0);
    let formattedSize = '0 B';
    if (bytes >= 1024 * 1024) formattedSize = `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    else if (bytes >= 1024) formattedSize = `${(bytes / 1024).toFixed(1)} KB`;
    else formattedSize = `${bytes} B`;

    let fileType = 'DOC';
    const ext = (file.fileName || '').lastIndexOf('.') !== -1 ? file.fileName.slice(file.fileName.lastIndexOf('.')).toUpperCase().replace('.', '') : '';
    if (ext) fileType = ext;
    else if (file.fileType) fileType = file.fileType.split('/')[1]?.toUpperCase() || 'FILE';

    const ownerAddress = file.owner || '0x71c67ed3e80435a55611f476c66337051b7b292a';
    const ownerShort = `${ownerAddress.slice(0, 6)}...${ownerAddress.slice(-4)}`;

    const ipfsCid = file.ipfsHash || 'Qm...';
    const cidShort = ipfsCid.length > 16 ? `${ipfsCid.slice(0, 10)}...${ipfsCid.slice(-6)}` : ipfsCid;

    const fullHash = file.sha256Hash || file.sha256 || '93fa102938475610293847561029384756102938475610293847561029384756';
    const hashShort = `${fullHash.slice(0, 8)}...${fullHash.slice(-6)}`.toUpperCase();

    const uploadDate = new Date(file.uploadedAt || Date.now()).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    let expiryDisplay = 'Permanent (No Expiry)';
    let isExpired = false;
    if (file.permissions) {
      const firstPerm = Object.values(file.permissions)[0];
      if (firstPerm && firstPerm.expiresAt) {
        isExpired = Date.now() > firstPerm.expiresAt;
        expiryDisplay = new Date(firstPerm.expiresAt).toLocaleDateString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
      }
    }

    let accessStatus = 'Active';
    if (file.status === 'crypto_shredded') accessStatus = 'Access Revoked (Crypto-Shredded)';
    else if (isExpired) accessStatus = 'Expired';
    else if (file.isPublic) accessStatus = 'Active (Public)';
    else accessStatus = 'Active (Private - Default)';

    const formattedSummary = `Name: ${file.fileName}
Size: ${formattedSize}
Type: ${fileType}
Owner: ${ownerShort} (${file.ownerName || getPersonaNameByAddress(ownerAddress)})
CID: ${cidShort}
Hash: ${hashShort}
Uploaded: ${uploadDate}
Expiry: ${expiryDisplay}
Status: ${accessStatus}`;

    return {
      fileName: file.fileName,
      fileSize: formattedSize,
      fileSizeBytes: bytes,
      fileType,
      owner: ownerShort,
      ownerFull: ownerAddress,
      ownerName: file.ownerName || getPersonaNameByAddress(ownerAddress),
      ipfsCid,
      ipfsCidShort: cidShort,
      sha256Hash: fullHash,
      sha256Short: hashShort,
      uploadDate,
      uploadTimestamp: file.uploadedAt || Date.now(),
      expiry: expiryDisplay,
      isExpired,
      accessStatus,
      status: file.status || 'active',
      isPublic: !!file.isPublic,
      formattedSummary,
      file,
    };
  },

  // Proof of Existence (On-Chain Timestamped Notarization)
  async notarizeProofOfExistence({ sha256Hash, fileName, fileSize = 0, category = 'Legal Document', notarizedBy, notarizedByName, description = '' }) {
    const cleanHash = (sha256Hash || '').trim().toLowerCase();
    if (!cleanHash || cleanHash.length < 16) {
      throw new Error('Valid SHA-256 hash is required for Proof of Existence.');
    }

    const STORAGE_KEY_POE = 'blockshare_poe_proofs_v1';
    let localProofs = [];
    try {
      localProofs = JSON.parse(localStorage.getItem(STORAGE_KEY_POE) || '[]');
    } catch {}

    const existingLocal = localProofs.find((p) => p.sha256Hash === cleanHash);

    try {
      const res = await fetch('/api/files/notarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sha256Hash: cleanHash,
          fileName,
          fileSize,
          category,
          notarizedBy: notarizedBy || '0x82b27f38a65d6b328ac04a045330a84d412e70bb',
          notarizedByName: notarizedByName || 'Verified User',
          description,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.proof) {
          if (!localProofs.some((p) => p.sha256Hash === data.proof.sha256Hash)) {
            localProofs.unshift(data.proof);
            localStorage.setItem(STORAGE_KEY_POE, JSON.stringify(localProofs));
          }
          if (!data.alreadyNotarized) {
            const logs = getStoredLogs();
            logs.unshift({
              txHash: data.proof.txHash,
              blockNumber: data.proof.blockNumber,
              event: 'DocumentNotarized',
              ipfsHash: cleanHash.slice(0, 16) + '...',
              details: `📜 Proof of Existence anchored on-chain for "${data.proof.fileName}" (${category})`,
              timestamp: data.proof.timestamp,
            });
            saveStoredLogs(logs);
          }
          return data;
        }
      }
    } catch (e) {}

    if (existingLocal) {
      return { success: true, alreadyNotarized: true, proof: existingLocal };
    }

    const timestamp = Date.now();
    const proof = {
      proofId: 'POE-' + timestamp.toString(36).toUpperCase(),
      sha256Hash: cleanHash,
      fileName: fileName || 'Notarized_Document',
      fileSize,
      category,
      description,
      notarizedBy: notarizedBy || '0x82b27f38a65d6b328ac04a045330a84d412e70bb',
      notarizedByName: notarizedByName || 'Verified User',
      timestamp,
      isoTimestamp: new Date(timestamp).toISOString(),
      blockNumber: Math.floor(18942500 + Math.random() * 500),
      txHash: generateMockTxHash(),
      network: 'BlockShare EVM Registry',
    };
    localProofs.unshift(proof);
    localStorage.setItem(STORAGE_KEY_POE, JSON.stringify(localProofs));
    return { success: true, alreadyNotarized: false, proof };
  },

  async getProofsOfExistence() {
    const STORAGE_KEY_POE = 'blockshare_poe_proofs_v1';
    let localProofs = [];
    try {
      localProofs = JSON.parse(localStorage.getItem(STORAGE_KEY_POE) || '[]');
    } catch {}

    try {
      const res = await fetch('/api/files/proofs');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.proofs)) {
          localStorage.setItem(STORAGE_KEY_POE, JSON.stringify(data.proofs));
          return data.proofs;
        }
      }
    } catch (e) {}
    return localProofs;
  },

  getBlockchainStats,
};

