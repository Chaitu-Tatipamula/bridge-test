import { SigningStargateClient, GasPrice, accountFromAny, defaultRegistryTypes } from "@cosmjs/stargate";
import type { Account, StdFee } from "@cosmjs/stargate";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { MsgTransfer } from "cosmjs-types/ibc/applications/transfer/v1/tx";
import { Height } from "cosmjs-types/ibc/core/client/v1/client";
import { Coin } from "cosmjs-types/cosmos/base/v1beta1/coin";
import { Any } from "cosmjs-types/google/protobuf/any";
import { makeAuthInfoBytes, makeSignDoc } from '@cosmjs/proto-signing'
import { Registry } from '@cosmjs/proto-signing'
import type { OfflineSigner } from "@cosmjs/proto-signing";
import { fromBase64 } from "@cosmjs/encoding";
import { Int53 } from "@cosmjs/math";
import * as pb_1 from 'google-protobuf'
import { ethermint } from "@tharsis/proto/dist/proto/ethermint/types/v1/account";
import { ethermint as crypto } from "@tharsis/proto/dist/proto/ethermint/crypto/v1/ethsecp256k1/keys";
import { PubKey } from "cosmjs-types/cosmos/crypto/secp256k1/keys";

export interface BlockXIBCTransferParams {
  sourcePort: string;
  sourceChannel: string;
  token: {
    denom: string;
    amount: string;
  };
  sender: string;
  receiver: string;
  timeoutHeight?: {
    revisionNumber: number;
    revisionHeight: number;
  };
  timeoutTimestamp?: number;
  memo?: string;
}

export interface BlockXIBCTransferResult {
  transactionHash: string;
  code: number;
  height: number;
  gasUsed: number;
  gasWanted: number;
  rawLog?: string;
}

let EthermintPubKeyCtor: any | null = null
let EthermintEthAccountCtor: any | null = null
try {
  EthermintPubKeyCtor = crypto.crypto.v1.ethsecp256k1.PubKey
} catch (_) {
  EthermintPubKeyCtor = null
}
try {
  EthermintEthAccountCtor = ethermint.types.v1.EthAccount
} catch (_) {
  EthermintEthAccountCtor = null
}


/**
 * Create a SigningStargateClient that can parse Ethermint EthAccount Any types
 */
export async function createBlockxClient(rpcEndpoint: string, signer: any): Promise<SigningStargateClient> {  
  if (EthermintEthAccountCtor) {
    const ethermintAccountTypeUrl = '/ethermint.types.v1.EthAccount'
    const ethermintGeneratedType: any = {
      encode(message: any, writer: any = new (pb_1 as any).BinaryWriter()): any {
        const instance = new EthermintEthAccountCtor(message)
        instance.serialize(writer)
      },
      decode(input: any) {
        const instance = EthermintEthAccountCtor.deserialize(input)
        return instance
      },
      fromPartial(object: any) {
        const instance = new EthermintEthAccountCtor(object)
        return instance
      },
    }

    const registry = new Registry((defaultRegistryTypes).concat([[ethermintAccountTypeUrl, ethermintGeneratedType]]))

    const customAccountParser = (any: Any): Account => {
      if (any.typeUrl === ethermintAccountTypeUrl) {
        const ethAccount = registry.decode(any) as any
        const base = ethAccount.base_account
        if (!base) throw new Error('Missing base_account in EthAccount')
        return {
          address: base.address,
          pubkey: base.pub_key
            ? { type: base.pub_key.type_url, value: (base.pub_key.value as Uint8Array) as any }
            : null,
          accountNumber: Number(base.account_number),
          sequence: Number(base.sequence) || 0,
        }
      }
      return accountFromAny(any)
    }

    return SigningStargateClient.connectWithSigner(rpcEndpoint, signer, {
      accountParser: customAccountParser,
      gasPrice: createBlockXGasPrice(),
    })
  }

  // Fallback (no Ethermint parser available)
  return SigningStargateClient.connectWithSigner(rpcEndpoint, signer, {
    gasPrice: createBlockXGasPrice(),
  })
}

/**
 * Create IBC transfer message using direct protobuf construction
 * Based on Cosmos gRPC playground patterns
 */
export function createBlockXIBCTransferMessage(params: BlockXIBCTransferParams): any {
  const { 
    sourcePort, 
    sourceChannel, 
    token, 
    sender, 
    receiver, 
    timeoutHeight, 
    timeoutTimestamp
  } = params;

  // Create the coin object
  const coin = Coin.fromPartial({
    denom: token.denom,
    amount: token.amount,
  });

  // Create timeout height if provided
  let height: Height | undefined;
  if (timeoutHeight) {
    height = Height.fromPartial({
      revisionNumber: BigInt(timeoutHeight.revisionNumber),
      revisionHeight: BigInt(timeoutHeight.revisionHeight),
    });
  }

  // Create the IBC transfer message using the same pattern as the playground
  const msg = {
    typeUrl: "/ibc.applications.transfer.v1.MsgTransfer",
    value: MsgTransfer.fromPartial({
      sourcePort,
      sourceChannel,
      token: coin,
      sender,
      receiver,
      timeoutHeight: height,
      timeoutTimestamp: timeoutTimestamp ? BigInt(timeoutTimestamp) : undefined,
      // Note: memo field is not supported in MsgTransfer protobuf
    }),
  };

  return msg;
}

/**
 * Custom signing function for BlockX (Ethermint) accounts
 * Based on the Cosmos gRPC playground sign function
 */
async function signBlockXTransaction(
  client: SigningStargateClient,
  signer: any,
  chainId: string,
  signerAddress: string,
  signerData: { accountNumber: number; sequence: number },
  messages: any[],
  fee: StdFee,
  memo: string = ""
): Promise<Uint8Array> {
  const { accountNumber, sequence } = signerData
  const accountFromSigner = (await signer.getAccounts()).find(
    (account: any) => account.address === signerAddress
  )
  if (!accountFromSigner) {
    throw new Error('Failed to retrieve account from signer')
  }

  const pubkeyBytes = accountFromSigner.pubkey
  if (!accountNumber || !sequence || !pubkeyBytes) {
    throw new Error('accountNumber, sequence or pubkeyBytes is null')
  }

  // Use the same pubkey type that's stored in the account
  const account = await client.getAccount(signerAddress)
  let pubk: Any
  
  if (account?.pubkey?.type === '/ethermint.crypto.v1.ethsecp256k1.PubKey' && EthermintPubKeyCtor) {
    // Account uses Ethermint pubkey, so we must use the same type
    const pubKey = new EthermintPubKeyCtor({ key: pubkeyBytes })
    pubk = Any.fromPartial({
      typeUrl: '/ethermint.crypto.v1.ethsecp256k1.PubKey',
      value: pubKey.serializeBinary(),
    })
  } else {
    // Account uses standard secp256k1 pubkey
    const pubKey = PubKey.fromPartial({ key: pubkeyBytes })
    pubk = Any.fromPartial({
      typeUrl: '/cosmos.crypto.secp256k1.PubKey',
      value: PubKey.encode(pubKey).finish(),
    })
  }

  const txBodyEncodeObject = {
    typeUrl: '/cosmos.tx.v1beta1.TxBody',
    value: { messages, memo },
  }
  const txBodyBytes = client.registry.encode(txBodyEncodeObject)
  const gasLimit = Int53.fromString(fee.gas).toNumber()

  const authInfoBytes = makeAuthInfoBytes(
    [{ pubkey: pubk, sequence }],
    fee.amount,
    gasLimit,
    signerAddress,
    signerAddress
  )

  const signDoc = makeSignDoc(txBodyBytes, authInfoBytes, chainId, accountNumber)
  const { signature, signed } = await signer.signDirect(signerAddress, signDoc)

  return TxRaw.encode({
    bodyBytes: signed.bodyBytes,
    authInfoBytes: signed.authInfoBytes,
    signatures: [fromBase64(signature.signature)],
  }).finish()
}

/**
 * Perform IBC transfer using BlockX-specific signing and broadcasting
 * Based on Cosmos gRPC playground approach
 */
export async function performBlockXIBCTransfer(
  client: SigningStargateClient,
  signer: OfflineSigner,
  chainId: string,
  params: BlockXIBCTransferParams,
  fee: StdFee
): Promise<BlockXIBCTransferResult> {
  try {

    // Validate inputs
    if (!params.token.amount || params.token.amount === '0' || isNaN(Number(params.token.amount))) {
      throw new Error(`Invalid token amount: ${params.token.amount}`);
    }

    // Get account info
    const account = await client.getAccount(params.sender);

    if (!account || account.sequence === undefined || account.accountNumber === undefined) {
      throw new Error("Failed to retrieve account sequence or number. Account may be uninitialized.");
    }

    // Create signer data
    const signerData = {
      accountNumber: account.accountNumber,
      sequence: account.sequence,
    };

    // Create IBC transfer message
    const msg = createBlockXIBCTransferMessage(params);
  
    const txRawBytes = await signBlockXTransaction(
      client,
      signer,
      chainId,
      params.sender,
      signerData,
      [msg],
      fee,
      params.memo || ""
    );

    // Broadcast the transaction
    const result = await client.broadcastTx(txRawBytes);

    
    if (result.code !== 0) {
      throw new Error(`Transaction failed with code ${result.code}: ${result.rawLog}`);
    }
    
    
    return {
      transactionHash: result.transactionHash,
      code: result.code,
      height: Number(result.height),
      gasUsed: Number(result.gasUsed),
      gasWanted: Number(result.gasWanted),
      rawLog: result.rawLog,
    };

  } catch (error: any) {
    console.error('❌ BlockX IBC transfer failed:', error);
    
    // Provide more specific error messages
    if (error.message.includes('insufficient funds')) {
      throw new Error(`Insufficient funds for IBC transfer. Please check your balance and gas fees.`);
    } else if (error.message.includes('sequence')) {
      throw new Error(`Account sequence error. Please try again.`);
    } else if (error.message.includes('timeout')) {
      throw new Error(`Transaction timeout. Please try again with higher gas.`);
    } else if (error.message.includes('channel')) {
      throw new Error(`IBC channel error. Please check the channel configuration.`);
    }
    
    throw error;
  }
}

/**
 * Create timeout timestamp for IBC transfers (10 minutes from now)
 * Based on playground pattern
 */
export function createBlockXTimeoutTimestamp(): number {
  const stamp = Date.now();
  const timeoutInNanos = (stamp + 600 * 1000) * 1e6; // 10 minutes
  return Math.floor(timeoutInNanos);
}

/**
 * Create timeout height for IBC transfers (optional)
 */
export function createBlockXTimeoutHeight(revisionNumber: number = 0, revisionHeight: number = 0) {
  return {
    revisionNumber,
    revisionHeight,
  };
}

/**
 * Create BlockX-specific fee for IBC transfers
 * Based on playground fee structure
 */
export function createBlockXIBCFee(): StdFee {
  return {
    amount: [
      {
        denom: "abcx",
        amount: "2000000000000000", // 0.002 BCX
      },
    ],
    gas: "400000", // Higher gas for IBC on Ethermint
  };
}

/**
 * Create BlockX gas price configuration
 */
export function createBlockXGasPrice(): GasPrice {
  return GasPrice.fromString("5000000000abcx"); // 5 Gwei in BCX
}
