/* eslint-env mocha */

const { Physics, PlayerState } = require('prismarine-physics')
const { Vec3 } = require('vec3')
const expect = require('expect')

// An open or closed trapdoor at y=61 over a ladder at y=60, both facing north. The
// player moves east through the trapdoor's block for one tick; a climbable block caps
// the move at 0.15.
function moveThroughTrapdoor (version, trapdoorName, open) {
  const mcData = require('minecraft-data')(version)
  const Block = require('prismarine-block')(version)
  const ladder = Block.fromProperties('ladder', { facing: 'north', waterlogged: false }, 0)
  const trapdoor = Block.fromProperties(trapdoorName, { facing: 'north', half: 'bottom', open, powered: false, waterlogged: false }, 0)
  const air = mcData.blocksByName.air.id

  const world = {
    getBlock: (pos) => {
      const at = pos.floored()
      let b
      if (at.x === 0 && at.z === 0 && at.y === 61) b = new Block(trapdoor.type, 0, 0, trapdoor.stateId)
      else if (at.x === 0 && at.z === 0 && at.y === 60) b = new Block(ladder.type, 0, 0, ladder.stateId)
      else b = new Block(air, 0, 0)
      b.position = at
      return b
    }
  }

  const physics = Physics(mcData, world)
  const controls = { forward: false, back: false, left: false, right: false, jump: false, sprint: false, sneak: false }
  const player = {
    entity: {
      position: new Vec3(0.5, 61.1875, 0.5),
      velocity: new Vec3(0.5, 0, 0),
      onGround: false,
      isInWater: false,
      isInLava: false,
      isInWeb: false,
      isCollidedHorizontally: false,
      isCollidedVertically: false,
      elytraFlying: false,
      yaw: 0,
      pitch: 0,
      effects: {}
    },
    jumpTicks: 0,
    jumpQueued: false,
    fireworkRocketDuration: 0,
    version,
    inventory: { slots: [] }
  }
  physics.simulatePlayer(new PlayerState(player, controls), world).apply(player)
  return player.entity.position.x - 0.5
}

describe('Trapdoor above a ladder on 1.21+ and with newer trapdoors', () => {
  const cases = [
    ['1.20.4', ['bamboo_trapdoor']],
    ['1.21.1', ['oak_trapdoor', 'iron_trapdoor', 'bamboo_trapdoor', 'copper_trapdoor', 'waxed_weathered_copper_trapdoor']],
    ['1.21.4', ['pale_oak_trapdoor']],
    ['26.1', ['oak_trapdoor', 'iron_trapdoor', 'pale_oak_trapdoor', 'bamboo_trapdoor', 'oxidized_copper_trapdoor', 'waxed_exposed_copper_trapdoor']]
  ]
  for (const [version, names] of cases) {
    for (const name of names) {
      it(`open ${name} is climbable in ${version}`, () => {
        expect(moveThroughTrapdoor(version, name, true)).toBeCloseTo(0.15)
      })
      it(`closed ${name} is not climbable in ${version}`, () => {
        expect(moveThroughTrapdoor(version, name, false)).toBeCloseTo(0.5)
      })
    }
  }
})
