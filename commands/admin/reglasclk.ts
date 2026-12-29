import type { Command } from "#context";
const command: Command = {
  command: ["reglasclk"], description: "Muestra reglas base de CLK.",
  async execute(ctx) {
    await ctx.reply(`ᗜᗜ ׂ₎🎮ິㅤ࣭ㅤׄㅤ 𝗥𝗲𝗴𝗹𝗮𝘀 𝗖𝗟𝗞\n\n> 🩰 Vida y armas permitidas se confirman antes de empezar.\n> 🦢 Respetar límites de armas/habilidades que establezca la sala.\n> 🪞 No usar hacks, macros ni herramientas externas.\n> 🫧 Respetar las reglas acordadas por ambos equipos; pueden variar por torneo.`);
  }
}; export default command;
