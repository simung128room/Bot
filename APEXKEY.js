import { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, InteractionType, EmbedBuilder } from 'discord.js';
import axios from 'axios';

// ==========================================
// การตั้งค่าบอท Discord (แก้ไขส่วนนี้ก่อนใช้งาน)
// ==========================================
// 1. นำ Token จาก https://discord.com/developers/applications มาใส่
const DISCORD_TOKEN = process.env.DISCORD_TOKEN || 'MTUwMjYyODk3NTY5OTAzODI4OA.G9lWbC.u04-Xq9_ZWHsz4MIB3aGzcXFwpd5Qjfo9INDnQ';

// 2. นำ Client ID (Application ID) จากหน้าบอทมาใส่
const CLIENT_ID = process.env.CLIENT_ID || '1502628975699038288'; // << เปลี่ยนเป็น Client ID ของคุณ

// 3. (เลือกได้) ใส่ ID เซิฟเวอร์ที่ต้องการให้แสดงคำสั่ง ถ้าอยากให้คำสั่งใช้ได้ทุกเซิร์ฟเวอร์ที่บอทอยู่ ให้เว้นว่างไว้ (ลบข้อความออกให้เหลือ '')
const GUILD_ID = process.env.GUILD_ID || '';

// 4. URL ของเว็บไซต์คุณที่มี API ตรวจคีย์ (อันนี้ตัวอย่าง ถ้าคุณเอาตั้งค่าเว็บจริงให้เปลี่ยน localhost:3000 เป็นโดเมนเว็บคุณ)
const WEB_API_URL = 'https://apexcheck.space/api/discord-redeem';

// 5. รหัสลับเพื่อให้มั่นใจว่าคนอื่นลบแกล้งยิง API เราไม่ได้ (ต้องตรงกับใน server.ts)
const WEB_API_SECRET = 'MY_SECRET_DISCORD_TOKEN_1234';

// ==========================================

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

// สร้างคำสั่ง Slash Command สำหรับตั้งค่าปุ่ม
const commands = [
  new SlashCommandBuilder()
    .setName('setup')
    .setDescription('ตั้งค่าปุ่มสำหรับกดรับยศ (แอดมินเท่านั้น)')
    .addStringOption(option => 
      option.setName('title')
        .setDescription('ข้อความหลัก (หัวข้อ)')
        .setRequired(true))
    .addStringOption(option => 
      option.setName('description')
        .setDescription('ข้อความย่อย (รายละเอียด)')
        .setRequired(true))
    .addStringOption(option => 
      option.setName('image_url')
        .setDescription('ลิ้งรูปภาพ (ถ้าไม่มีให้ใส่ none)')
        .setRequired(true))
    .addStringOption(option => 
      option.setName('button_name')
        .setDescription('ชื่อปุ่มกด')
        .setRequired(true))
    .addRoleOption(option =>
      option.setName('role')
        .setDescription('ยศที่จะได้เมื่อกรอกคีย์ผ่าน')
        .setRequired(true)),
];

// ลงทะเบียนคำสั่ง Slash Command ไปที่ Discord
const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

(async () => {
  try {
    console.log('เริ่มลงทะเบียนคำสั่ง Slash (/) ...');

    if (GUILD_ID && GUILD_ID !== 'YOUR_GUILD_ID_HERE') {
      await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands },
      );
      console.log(`ลงทะเบียนคำสั่งในเซิฟเวอร์ ${GUILD_ID} สำเร็จ`);
    } else {
      await rest.put(
        Routes.applicationCommands(CLIENT_ID),
        { body: commands },
      );
      console.log('ลงทะเบียนคำสั่งทุกเซิฟเวอร์ (Global) สำเร็จ');
    }
  } catch (error) {
    console.error('เกิดข้อผิดพลาดในการลงทะเบียนคำสั่ง:', error);
  }
})();

// เมื่อบอทพร้อม
client.on('ready', () => {
  console.log(`บอท ${client.user.tag} พร้อมใช้งานแล้ว!`);
});

// จัดการเหตุการณ์เมื่อมีคนใช้คำสั่ง
client.on('interactionCreate', async interaction => {
  // เมื่อใช้คำสั่ง /setup
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'setup') {
      // ตรวจสอบว่าเป็น Admin หรือไม่ (เช็คสิทธิ์ ManageGuild)
      if (!interaction.memberPermissions.has('ManageGuild')) {
        return interaction.reply({ content: 'คุณไม่มีสิทธิ์ใช้คำสั่งนี้', ephemeral: true });
      }

      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const imageUrl = interaction.options.getString('image_url');
      const buttonName = interaction.options.getString('button_name');
      const role = interaction.options.getRole('role');

      const embed = new EmbedBuilder()
        .setTitle(title)
        .setDescription(description)
        .setColor(0x1E90FF);
      
      if (imageUrl && imageUrl.toLowerCase() !== 'none' && imageUrl.startsWith('http')) {
        embed.setImage(imageUrl);
      }

      // สร้างปุ่ม ฝัง Role ID ไว้ใน Custom ID
      const row = new ActionRowBuilder()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`btn_redeem_${role.id}`)
            .setLabel(buttonName)
            .setStyle(ButtonStyle.Primary),
        );

      await interaction.reply({ embeds: [embed], components: [row] });
    }
  }

  // เมื่อกดปุ่มจากข้อความ
  if (interaction.isButton()) {
    if (interaction.customId.startsWith('btn_redeem_')) {
      const targetRoleId = interaction.customId.replace('btn_redeem_', '');
      // สร้าง Modal (ป๊อปอัพ) และส่ง Role ID ต่อไปทาง Custom ID ของ Modal
      const modal = new ModalBuilder()
        .setCustomId(`modal_redeem_${targetRoleId}`)
        .setTitle('รับยศของคุณ');

      // สร้างช่องกรอกข้อความ
      const keyInput = new TextInputBuilder()
        .setCustomId('key_input')
        .setLabel('กรุณากรอกคีย์เกี่ยวกับสินค้าของคุณ')
        .setPlaceholder('EX: XXXXX-XXXXX-XXXXX')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const actionRow = new ActionRowBuilder().addComponents(keyInput);
      modal.addComponents(actionRow);

      // โชว์ Modal
      await interaction.showModal(modal);
    }
  }

  // เมื่อกดส่งจาก Modal
  if (interaction.type === InteractionType.ModalSubmit) {
    if (interaction.customId.startsWith('modal_redeem_')) {
      const targetRoleId = interaction.customId.replace('modal_redeem_', '');
      const key = interaction.fields.getTextInputValue('key_input');

      // แจ้งว่ากำลังตรวจสอบ
      await interaction.deferReply({ ephemeral: true });

      try {
        // ส่งข้อมูลไปถาม API เว็บไซต์
        const response = await axios.post(WEB_API_URL, {
          key: key,
          secret: WEB_API_SECRET
        });

        if (response.data.success) {
          // ให้ยศ
          const member = interaction.member;
          const role = interaction.guild.roles.cache.get(targetRoleId);
          
          if (!role) {
            await interaction.editReply('❌ ไม่พบยศที่คุณต้องการแจก โปรดติดต่อแอดมิน');
            return;
          }

          // ตรวจสอบว่ามี Role อยู่แล้วหรือไม่
          if (member.roles.cache.has(targetRoleId)) {
             await interaction.editReply(`❌ คุณมียศ <@&${role.id}> อยู่แล้ว!`);
             return;
          }

          await member.roles.add(role);
          
          await interaction.editReply(`✅ รับยศสำเร็จ! ยินดีด้วยคุณได้รับยศ <@&${role.id}>`);
        }
      } catch (error) {
        if (error.response && error.response.data) {
          await interaction.editReply(`❌ เกิดข้อผิดพลาด: ${error.response.data.error || 'คีย์อาจจะไม่ถูกต้องหรือถูกใช้ไปแล้ว'}`);
        } else {
          console.error(error);
          await interaction.editReply('❌ เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิฟเวอร์ โปรดลองใหม่ภายหลัง');
        }
      }
    }
  }
});

// เริ่มเชื่อมต่อบอท
client.login(DISCORD_TOKEN);
