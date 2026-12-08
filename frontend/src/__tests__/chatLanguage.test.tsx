import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerLanguagePicker } from "../components/farmer/AnswerLanguagePicker";
import { MaisyAnswer } from "../components/farmer/MaisyAnswer";
import { initialChatLanguage, rememberChatLanguage } from "../lib/chatLanguage";

beforeEach(() => localStorage.clear());

describe("answer language", () => {
  it("starts from this phone's last choice, then the profile, then Tagalog", () => {
    expect(initialChatLanguage(undefined)).toBe("filipino");
    expect(initialChatLanguage("ilocano")).toBe("ilocano");
    expect(initialChatLanguage("klingon")).toBe("filipino");
    rememberChatLanguage("english");
    expect(initialChatLanguage("ilocano")).toBe("english");
  });

  it("offers the three languages and reports the choice", () => {
    const onChange = vi.fn();
    render(<AnswerLanguagePicker value="filipino" onChange={onChange} />);
    // It is a backup: Maisy follows the language the farmer types in.
    expect(screen.getByRole("group", { name: /Karaniwang wika/ })).toHaveAccessibleDescription(
      /Sasagot si Maisy sa wikang ginamit mo/,
    );
    expect(screen.getByRole("radio", { name: "Tagalog" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Ilocano" }));
    expect(onChange).toHaveBeenCalledWith("ilocano");
  });
});

describe("quote translations", () => {
  it("keeps the exact words and shows the AI translation under them", () => {
    render(
      <MemoryRouter>
        <MaisyAnswer
          text="Durugin ang mga itlog. [1]"
          grounding="FULL"
          sources={[
            {
              title: "IPM",
              source: "DA",
              passage: "Hand control: farmers can crush visible egg masses by hand. Scout often.",
              quotes: ["farmers can crush visible egg masses by hand", "Scout often"],
              translations: ["Maaaring durugin ng magsasaka ang mga itlog gamit ang kamay", null],
            },
          ]}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Tingnan ang sanggunian 1" }));
    expect(screen.getByText("“farmers can crush visible egg masses by hand”", { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText("Salin ng AI:")).toHaveLength(1);
    expect(screen.getByText(/Maaaring durugin ng magsasaka/)).toBeInTheDocument();
  });
});
