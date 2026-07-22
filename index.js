require("dotenv").config();

const {
    Client,
    GatewayIntentBits,
    REST,
    Routes,
    SlashCommandBuilder,
    PermissionFlagsBits
} = require("discord.js");

const {
    joinVoiceChannel,
    createAudioPlayer,
    createAudioResource,
    AudioPlayerStatus,
    NoSubscriberBehavior
} = require("@discordjs/voice");


const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates
    ]
});


const QUEUE_CHANNEL_ID = process.env.QUEUE_CHANNEL_ID;

let activeGuilds = new Set();

// Queue announcement toggle
let queueEnabled = true;


client.once("clientReady", async () => {

    console.log("--------------------------------");
    console.log(`✅ Logged in as ${client.user.tag}`);
    console.log("--------------------------------");

    // Register slash command
    const commands = [
        new SlashCommandBuilder()
            .setName("queuetts")
            .setDescription("Enable or disable the queue announcement.")
            .addBooleanOption(option =>
                option
                    .setName("enabled")
                    .setDescription("True = enable, False = disable")
                    .setRequired(true)
            )
            .setDefaultMemberPermissions(
                PermissionFlagsBits.ManageGuild
            )
            .toJSON()
    ];

    const rest = new REST({ version: "10" })
        .setToken(process.env.TOKEN);

    try {

        await rest.put(
            Routes.applicationCommands(client.user.id),
            { body: commands }
        );

        console.log("✅ Slash command registered.");

    } catch (err) {

        console.error(
            "Failed to register slash command:",
            err
        );

    }

});


// Slash command handler
client.on("interactionCreate", async interaction => {

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName !== "queuetts") return;

    queueEnabled =
        interaction.options.getBoolean("enabled");

    await interaction.reply({

        content: queueEnabled
            ? "✅ Queue announcements ENABLED."
            : "⛔ Queue announcements DISABLED.",

        ephemeral: true

    });

});


client.on("voiceStateUpdate", async (oldState, newState) => {

    // New toggle check
    if (!queueEnabled) {
        return;
    }

    const member = newState.member;

    // Ignore bots
    if (!member || member.user.bot) {
        return;
    }

    // Only detect new joins
    if (oldState.channelId) {
        return;
    }

    // Only queue VC
    if (newState.channelId !== QUEUE_CHANNEL_ID) {
        return;
    }

    const guild = newState.guild;
    const channel = newState.channel;

    console.log(
        `🎧 ${member.user.tag} joined queue`
    );

    if (activeGuilds.has(guild.id)) {

        console.log(
            "⏳ Announcement already playing"
        );

        return;

    }

    activeGuilds.add(guild.id);

    let connection;

    try {

        connection = joinVoiceChannel({

            channelId: channel.id,

            guildId: guild.id,

            adapterCreator:
                guild.voiceAdapterCreator,

            selfDeaf: false

        });


        const player = createAudioPlayer({

            behaviors: {

                noSubscriber:
                    NoSubscriberBehavior.Play

            }

        });


        const resource = createAudioResource(
            "./sounds/queue.mp3"
        );


        connection.subscribe(player);

        player.play(resource);

        console.log(
            "🔊 Playing announcement"
        );


        player.on(
            AudioPlayerStatus.Playing,
            () => {

                console.log(
                    "▶️ Audio started"
                );

            }
        );


        player.on(
            AudioPlayerStatus.Idle,
            () => {

                console.log(
                    "✅ Audio finished"
                );

                setTimeout(() => {

                    try {

                        connection.destroy();

                    } catch {}

                    activeGuilds.delete(
                        guild.id
                    );

                    console.log(
                        "👋 Left VC"
                    );

                }, 3000);

            }
        );


        player.on(
            "error",
            (error) => {

                console.log(
                    "❌ Audio error:",
                    error
                );

                try {

                    connection.destroy();

                } catch {}

                activeGuilds.delete(
                    guild.id
                );

            }
        );


    } catch (error) {

        console.log(
            "❌ Voice connection error:",
            error
        );

        try {

            if (connection) {
                connection.destroy();
            }

        } catch {}

        activeGuilds.delete(
            guild.id
        );

    }

});


client.login(process.env.TOKEN);
