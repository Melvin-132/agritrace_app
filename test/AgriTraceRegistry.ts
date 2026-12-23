import { expect } from 'chai'
import { network } from 'hardhat'

const { ethers } = await network.create()

describe('AgriTraceRegistry', function () {
  it('records immutable lot proofs and ignores duplicate anchors', async function () {
    const registry = await ethers.deployContract('AgriTraceRegistry')
    const lotKey = ethers.keccak256(ethers.toUtf8Bytes('AG-26-0048'))
    const proofHash = ethers.keccak256(ethers.toUtf8Bytes('harvest event'))

    await expect(registry.anchorProof(lotKey, proofHash)).to.emit(registry, 'ProofAnchored')

    await registry.anchorProof(lotKey, proofHash)

    expect(await registry.hasProof(lotKey, proofHash)).to.equal(true)
    expect(await registry.proofCount(lotKey)).to.equal(1n)
  })

  it('rejects proof submissions from a non-owner', async function () {
    const registry = await ethers.deployContract('AgriTraceRegistry')
    const [, otherActor] = await ethers.getSigners()
    const lotKey = ethers.keccak256(ethers.toUtf8Bytes('AG-26-0048'))
    const proofHash = ethers.keccak256(ethers.toUtf8Bytes('harvest event'))

    await expect(registry.connect(otherActor).anchorProof(lotKey, proofHash))
      .to.be.revertedWithCustomError(registry, 'Unauthorized')
  })
})
