require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  Events,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

// Temporary application storage.
// This resets when bot restarts.
const tempApplications = new Map();
const fullApplications = new Map();

function requiredEnv(name) {
  if (!process.env[name]) {
    throw new Error(`Missing .env value: ${name}`);
  }
  return process.env[name];
}

const GUILD_ID = requiredEnv('GUILD_ID');
const VERIFIED_ROLE_ID = requiredEnv('VERIFIED_ROLE_ID');
const STAFF_ROLE_ID = requiredEnv('STAFF_ROLE_ID');
const APPLICATION_STATUS_CHANNEL_ID = requiredEnv('APPLICATION_STATUS_CHANNEL_ID');

function makeApplicationId(userId) {
  return `${userId}_${Date.now()}`;
}

function buildPanelEmbed() {
  return new EmbedBuilder()
    .setColor('#ff0000')
    .setTitle('🔥 WHITELIST APPLICATION')
    .setDescription(
      '**Join the battle. Be part of DISTRICT PVP.**\n\n' +
      'Click **Submit Application** and answer the main whitelist questions.\n\n' +
      '⚔️ **INTENSE PVP**\nFight. Survive. Dominate.\n\n' +
      '🌍 **ACTIVE COMMUNITY**\nPlay with active members.\n\n' +
      '💀 **FAIR PLAY**\nZero tolerance for toxicity.\n\n' +
      '📜 **SERVER RULES**\n' +
      '➤ No cheating, exploiting, or hacking.\n' +
      '➤ No toxicity, racism, or harassment.\n' +
      '➤ Respect all players and staff.\n' +
      '➤ Follow all server and Discord rules.'
    )
    .setImage('https://plain-apac-prod-public.komodecks.com/202605/08/mfIsDDtH9Xg7ujfBGeiF/image.png')
    .setFooter({ text: 'DISTRICT PVP • Only the strong survive' });
}
function buildStaffApplicationEmbed(app) {
  return new EmbedBuilder()
    .setColor('#ff0000')
    .setTitle('📨 New DISTRICT PVP Whitelist Application')
    .setDescription(`Applicant: <@${app.userId}>\nApplication ID: \`${app.id}\``)
    .addFields(
      { name: '1️⃣ Real Name', value: app.realName || 'Not provided' },
      { name: '2️⃣ Age', value: app.age || 'Not provided' },
      { name: '3️⃣ Why join DISTRICT PVP?', value: app.whyJoin || 'Not provided' },
      { name: '4️⃣ Read and agreed to all server rules?', value: app.rulesAgree || 'Not provided' },
      { name: '5️⃣ Previous PvP experience', value: app.pvpExperience || 'Not provided' },
      { name: '6️⃣ Banned before?', value: app.bannedBefore || 'Not provided' }
    )
    .setTimestamp();
}

async function sendTemporaryStatus(guild, content) {
  const channel = await guild.channels.fetch(APPLICATION_STATUS_CHANNEL_ID).catch(() => null);
  if (!channel) return;

  const msg = await channel.send(content).catch(() => null);
  if (msg) {
    setTimeout(() => {
      msg.delete().catch(() => {});
    }, 5 * 60 * 1000);
  }
}

async function dmStaffApplication(app) {
  const guild = await client.guilds.fetch(GUILD_ID);
  await guild.members.fetch();

  const staffMembers = guild.members.cache.filter(member =>
    !member.user.bot && member.roles.cache.has(STAFF_ROLE_ID)
  );

  if (staffMembers.size === 0) {
    await sendTemporaryStatus(guild, '⚠️ No staff members found with the STAFF_ROLE_ID.');
    return;
  }

  const embed = buildStaffApplicationEmbed(app);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`approve_${app.id}`)
      .setLabel('Approve')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`reject_${app.id}`)
      .setLabel('Reject With Reason')
      .setStyle(ButtonStyle.Danger)
  );

  for (const member of staffMembers.values()) {
    await member.send({
      embeds: [embed],
      components: [row]
    }).catch(() => {});
  }
}

async function approveApplication(interaction, appId) {
  const app = fullApplications.get(appId);

  if (!app) {
    await interaction.reply({
      content: '❌ Application not found or bot was restarted.',
      flags: 64
    });
    return;
  }

  if (app.status !== 'pending') {
    await interaction.reply({
      content: `⚠️ This application is already ${app.status}.`,
      flags: 64
    });
    return;
  }

  app.status = 'approved';
  app.decidedBy = interaction.user.id;

  const guild = await client.guilds.fetch(GUILD_ID);
  const member = await guild.members.fetch(app.userId).catch(() => null);

  if (member) {
    await member.roles.add(VERIFIED_ROLE_ID).catch(() => {});
  }

  const applicant = await client.users.fetch(app.userId).catch(() => null);

  if (applicant) {
    await applicant.send(
      '✅ **Congratulations! Your DISTRICT PVP whitelist application has been approved.**\n\n' +
      'You have received the Verified role. Welcome to DISTRICT PVP!'
    ).catch(() => {});
  }

  await sendTemporaryStatus(
    guild,
    `✅ <@${app.userId}> whitelist application **approved** by <@${interaction.user.id}>.`
  );

  await interaction.reply({
    content: `✅ Approved <@${app.userId}> and given Verified role.`,
    flags: 64
  });
}

async function rejectApplication(interaction, appId, reason) {
  const app = fullApplications.get(appId);

  if (!app) {
    await interaction.reply({
      content: '❌ Application not found or bot was restarted.',
      flags: 64
    });
    return;
  }

  if (app.status !== 'pending') {
    await interaction.reply({
      content: `⚠️ This application is already ${app.status}.`,
      flags: 64
    });
    return;
  }

  app.status = 'rejected';
  app.decidedBy = interaction.user.id;
  app.rejectReason = reason;

  const guild = await client.guilds.fetch(GUILD_ID);
  const applicant = await client.users.fetch(app.userId).catch(() => null);

  if (applicant) {
    await applicant.send(
      '❌ **Your DISTRICT PVP whitelist application has been rejected.**\n\n' +
      `**Reason:** ${reason}\n\n` +
      'You can apply again after fixing the issue.'
    ).catch(() => {});
  }

  await sendTemporaryStatus(
    guild,
    `❌ <@${app.userId}> whitelist application **rejected** by <@${interaction.user.id}>.\n**Reason:** ${reason}`
  );

  await interaction.reply({
    content: `❌ Rejected <@${app.userId}> with reason: ${reason}`,
    flags: 64
  });
}

client.once(Events.ClientReady, () => {
  console.log(`[DISTRICT PVP] Logged in as ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    // Slash command: /setup-whitelist
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'setup-whitelist') {
        await interaction.reply({
          content: '✅ Setting up whitelist panel...',
          flags: 64
        });

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('open_application_part1')
            .setLabel('✅ Submit Application')
            .setStyle(ButtonStyle.Danger)
        );

        await interaction.channel.send({
          embeds: [buildPanelEmbed()],
          components: [row]
        });

        await interaction.editReply({
          content: '✅ Whitelist panel sent.'
        });
      }
      return;
    }

    // Open first modal
    if (interaction.isButton() && interaction.customId === 'open_application_part1') {
      const modal = new ModalBuilder()
        .setCustomId('application_part1')
        .setTitle('DISTRICT PVP Application 1/2');

      const realName = new TextInputBuilder()
        .setCustomId('realName')
        .setLabel('1. What is your real name?')
        .setPlaceholder('Please enter your real name')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const age = new TextInputBuilder()
        .setCustomId('age')
        .setLabel('2. How old are you?')
        .setPlaceholder('Please enter your age')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const whyJoin = new TextInputBuilder()
        .setCustomId('whyJoin')
        .setLabel('3. Why do you want to join?')
        .setPlaceholder('Tell us why you want to be part of our server')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(realName),
        new ActionRowBuilder().addComponents(age),
        new ActionRowBuilder().addComponents(whyJoin)
      );

      await interaction.showModal(modal);
      return;
    }

    // Submit first modal
    if (interaction.isModalSubmit() && interaction.customId === 'application_part1') {
      const userId = interaction.user.id;

      tempApplications.set(userId, {
        realName: interaction.fields.getTextInputValue('realName'),
        age: interaction.fields.getTextInputValue('age'),
        whyJoin: interaction.fields.getTextInputValue('whyJoin')
      });

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_application_part2')
          .setLabel('Continue Application 2/2')
          .setStyle(ButtonStyle.Primary)
      );

      await interaction.reply({
        content: '✅ Part 1 saved. Click below to answer the remaining questions.',
        components: [row],
        flags: 64
      });
      return;
    }

    // Open second modal
    if (interaction.isButton() && interaction.customId === 'open_application_part2') {
      if (!tempApplications.has(interaction.user.id)) {
        await interaction.reply({
          content: '❌ Part 1 data not found. Please start again.',
          flags: 64
        });
        return;
      }

      const modal = new ModalBuilder()
        .setCustomId('application_part2')
        .setTitle('DISTRICT PVP Application 2/2');

      const rulesAgree = new TextInputBuilder()
        .setCustomId('rulesAgree')
        .setLabel('4. Read and agreed to all rules?')
        .setPlaceholder('Type Yes or No')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const pvpExperience = new TextInputBuilder()
        .setCustomId('pvpExperience')
        .setLabel('5. Played PvP servers before?')
        .setPlaceholder('If yes, tell your previous PvP experience')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      const bannedBefore = new TextInputBuilder()
        .setCustomId('bannedBefore')
        .setLabel('6. Ever banned from any server?')
        .setPlaceholder('If yes, explain the reason briefly')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(rulesAgree),
        new ActionRowBuilder().addComponents(pvpExperience),
        new ActionRowBuilder().addComponents(bannedBefore)
      );

      await interaction.showModal(modal);
      return;
    }

    // Submit second modal
    if (interaction.isModalSubmit() && interaction.customId === 'application_part2') {
      await interaction.deferReply({ flags: 64 });

      const userId = interaction.user.id;
      const part1 = tempApplications.get(userId);

      if (!part1) {
        await interaction.editReply('❌ Part 1 data not found. Please apply again.');
        return;
      }

      const rulesAgree = interaction.fields.getTextInputValue('rulesAgree');

      const app = {
        id: makeApplicationId(userId),
        userId,
        username: interaction.user.tag,
        realName: part1.realName,
        age: part1.age,
        whyJoin: part1.whyJoin,
        rulesAgree,
        pvpExperience: interaction.fields.getTextInputValue('pvpExperience'),
        bannedBefore: interaction.fields.getTextInputValue('bannedBefore'),
        status: 'pending',
        createdAt: Date.now()
      };

      tempApplications.delete(userId);
      fullApplications.set(app.id, app);

      const guild = await client.guilds.fetch(GUILD_ID);

      if (!rulesAgree.toLowerCase().includes('yes')) {
        await interaction.editReply('❌ You must agree to the server rules before applying.');
        return;
      }

      await dmStaffApplication(app);

      await sendTemporaryStatus(
        guild,
        `⏳ <@${userId}> whitelist application submitted. Waiting for staff review.`
      );

      await interaction.editReply(
        '✅ Your whitelist application has been submitted.\n⏳ Please wait for staff approval or rejection. You will get a DM.'
      );
      return;
    }

    // Staff approve
    if (interaction.isButton() && interaction.customId.startsWith('approve_')) {
      const appId = interaction.customId.replace('approve_', '');
      await approveApplication(interaction, appId);
      return;
    }

    // Staff reject button opens reason modal
    if (interaction.isButton() && interaction.customId.startsWith('reject_')) {
      const appId = interaction.customId.replace('reject_', '');

      const modal = new ModalBuilder()
        .setCustomId(`reject_reason_${appId}`)
        .setTitle('Reject Application');

      const reason = new TextInputBuilder()
        .setCustomId('reason')
        .setLabel('Rejection reason')
        .setPlaceholder('Enter the reason for rejection')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      modal.addComponents(new ActionRowBuilder().addComponents(reason));
      await interaction.showModal(modal);
      return;
    }

    // Staff rejection reason submit
    if (interaction.isModalSubmit() && interaction.customId.startsWith('reject_reason_')) {
      const appId = interaction.customId.replace('reject_reason_', '');
      const reason = interaction.fields.getTextInputValue('reason');
      await rejectApplication(interaction, appId, reason);
      return;
    }

  } catch (error) {
    console.error(error);

    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply('❌ Bot error occurred. Check terminal.');
      } else {
        await interaction.reply({
          content: '❌ Bot error occurred. Check terminal.',
          flags: 64
        });
      }
    } catch {}
  }
});

client.login(process.env.DISCORD_TOKEN);