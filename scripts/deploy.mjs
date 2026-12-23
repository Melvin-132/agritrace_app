import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { ContractFactory, JsonRpcProvider, Wallet } from 'ethers'

const root = process.cwd()
if (existsSync(resolve(root, '.env'))) process.loadEnvFile(resolve(root, '.env'))
const targetNetwork = process.env.AGRITRACE_NETWORK || 'local'
const rpcUrl = process.env.AGRITRACE_RPC_URL || (
  targetNetwork === 'sepolia'
    ? process.env.AGRITRACE_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com'
    : 'http://127.0.0.1:8545'
)
const artifactPath = resolve(root, 'artifacts/contracts/AgriTraceRegistry.sol/AgriTraceRegistry.json')
const deploymentPath = resolve(root, 'server/data/deployment.json')

async function deploy() {
  const artifact = JSON.parse(await readFile(artifactPath, 'utf8'))
  const provider = new JsonRpcProvider(rpcUrl)

  try {
    const network = await provider.getNetwork()
    let signer
    let networkName
    if (targetNetwork === 'local' && network.chainId === 31337n) {
      signer = await provider.getSigner()
      networkName = 'hardhat-local'
    } else if (targetNetwork === 'sepolia' && network.chainId === 11155111n) {
      const privateKey = process.env.AGRITRACE_DEPLOYER_PRIVATE_KEY
      if (!privateKey) throw new Error('AGRITRACE_DEPLOYER_PRIVATE_KEY doit être défini dans le fichier .env.')
      signer = new Wallet(privateKey, provider)
      networkName = 'sepolia'
    } else {
      throw new Error(`Le réseau ${network.chainId} ne correspond pas à la cible ${targetNetwork}. Vérifie le réseau demandé et AGRITRACE_RPC_URL.`)
    }

    const factory = new ContractFactory(artifact.abi, artifact.bytecode, signer)
    const contract = await factory.deploy()
    await contract.waitForDeployment()

    const deployment = {
      address: await contract.getAddress(),
      chainId: network.chainId.toString(),
      network: networkName,
      deployedAt: new Date().toISOString(),
    }
    await writeFile(deploymentPath, `${JSON.stringify(deployment, null, 2)}\n`, 'utf8')
    console.log(`AgriTraceRegistry déployé à ${deployment.address} sur ${networkName} (${deployment.chainId}).`)
  } finally {
    provider.destroy()
  }
}

deploy().catch((error) => {
  console.error('Échec du déploiement AgriTraceRegistry.', error)
  process.exitCode = 1
})