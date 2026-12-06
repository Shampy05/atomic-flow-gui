export const tokensDark = {
    gray: {
        0: "#FFFFFF",
        100: "#F7F7F7",
        200: "#E0E0E0",
        300: "#C2C2C2",
        400: "#A3A3A3",
        500: "#858585",
        600: "#666666",
        700: "#474747",
        800: "#2B2B2B",
        900: "#0F0F0F",
        1000: "#000000"
    },
    primary: {
        100: "#FFF0B2",
        200: "#FFE066",
        300: "#FFD633",
        400: "#FFCC00",
        500: "#E6B800",
        600: "#CCA300",
        700: "#B38F00",
        800: "#997A00",
        900: "#806600",
        1000: "#665200"
    },
    secondary: {
        100: "#F2E0FF",
        200: "#DAB6FF",
        300: "#C28CFF",
        400: "#AA61FF",
        500: "#9236FF",
        600: "#7A0BE6",
        700: "#6200CC",
        800: "#4A00B3",
        900: "#320099",
        1000: "#1A0080"
    }
}

function reverseTokens(tokensDark) {
    const reversedTokens = {}
    Object.entries(tokensDark).forEach(([key, value]) => {
    const keys = Object.keys(value)
    const values = Object.values(value)
    const length = keys.length
    const reversedValue = {}
    for (let i = 0; i < length; i++) {
        reversedValue[keys[i]] = values[length - 1 - i]
    }
    reversedTokens[key] = reversedValue
    })
    return reversedTokens
}

export const tokensLight = reverseTokens(tokensDark)

export const themeSettings = () => ({
    palette: {
        mode: "dark",
        primary: { main: "#eceae2", contrastText: "#22302a" },
        secondary: { main: "#f1d36a", contrastText: "#22302a" },
        error: { main: "#eba3b4" },
        background: { default: "#22302a", paper: "#2b3b34" },
        text: { primary: "#eceae2", secondary: "rgba(236, 234, 226, 0.68)" },
        divider: "rgba(236, 234, 226, 0.14)",
    },
    typography: {
        fontFamily: ["Red Hat Text", "system-ui", "sans-serif"].join(","),
        fontSize: 14,
    },
    shape: { borderRadius: 4 },
})
